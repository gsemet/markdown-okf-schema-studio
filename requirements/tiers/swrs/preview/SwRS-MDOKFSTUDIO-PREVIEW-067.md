---
type: SwRS
id: SwRS-MDOKFSTUDIO-PREVIEW-067
uuid: 02094b80-fbf2-4309-815a-0927d8883516
title: The exported file is self-contained and needs no script
description: When Markdown OKF Studio writes the exported file, Markdown OKF
  Studio SHALL embed the styles, theme, width, local images and, for a page with
  math, the math fonts, and leave in it no script, external stylesheet or
  reference to the editor, and nothing that makes a remote request when the file
  is opened.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-PREVIEW-018
scenarios:
- id: S1
  title: One file with no script
- id: S2
  title: Theme, width and images travel with the file
- id: S3
  title: Math, missing images and zoom
- id: S4
  title: A disguised script URL is dropped
- id: S5
  title: Opening the file makes no remote request
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/export/exportContent.ts
- src/core/export/htmlExport.ts
- src/core/export/remoteReferences.ts
- src/core/security/csp.ts
- src/session/features/htmlExport.ts
tested_in_files:
- test/core/export/htmlExport.test.ts
- test/page/htmlExportRemote.test.ts
- test/page/modules/exportSnapshot.test.ts
- test/session/htmlExport.test.ts
- test/visual/capture_export_html.py
- test/visual/exportHtmlScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## The exported file is self-contained and needs no script

### Normative behavior

When Markdown OKF Studio writes the exported file, Markdown OKF Studio SHALL embed the styles, theme, width, local
images and, for a page with math, the math fonts, and leave in it no script, external stylesheet or
reference to the editor, and nothing that makes a remote request when the file is opened.

### Scenario S1 (nominal): One file with no script

- GIVEN an exported page
- WHEN the file text is searched
- THEN it has no `<script`, no `<link`, no `@import`, no `javascript:`, no `on...=` attribute and no `vscode-` name

### Scenario S2 (nominal): Theme, width and images travel with the file

- GIVEN a cream preview at the default content width, with a local PNG
- WHEN the file is opened in a browser with JavaScript off
- THEN the page background and the content column width equal the preview's, and the image `src` is a `data:` URI

### Scenario S3 (boundary): Math, missing images and zoom

| Input | Outcome |
| --- | --- |
| A page with math | The KaTeX styles and fonts are embedded |
| A page without math | No KaTeX style is embedded |
| An image that cannot be read | It is left out and the closing message counts it |
| The preview zoomed to 150 % | The file is written at 100 % |

### Scenario S4 (refusal): A disguised script URL is dropped

| Input | Outcome |
| --- | --- |
| A link whose address starts with `javascript:` written with a tab, a line break or a leading control character or space inside or before the scheme | The attribute is dropped |
| A SMIL `set` or `animate` element whose `to`, `from`, `by` or `values` holds such an address | The attribute is dropped |
| A link with an `https:` address, or an animation value that is no address (`values="0;1"`) | The attribute is kept |

### Scenario S5 (refusal): Opening the file makes no remote request

A reference is local when it is `#id` or a `data:` URI; anything else is remote, `//host` and a relative path included.

| Input | Outcome |
| --- | --- |
| Any exported file | It carries the policy `default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'` once, in a `meta` element right after the character set and before every style sheet |
| A remote reference in a CSS value (`style`, `fill`, `stroke`, `clip-path`, `mask`, `filter`, `marker-start`, `marker-mid`, `marker-end`, `cursor`), read as a browser reads CSS: case, spaces, quotes, escapes, comments, `image-set()` and `src()` | The attribute is dropped, a fallback colour or a local reference beside it included |
| Inside `url()`, `src()`, `image-set()`, `image()` or `cross-fade()` of a CSS or an animation value, a function other than these, `type()`, a gradient, a colour or a size (`var()`, `if()`, a custom function, one not known yet) | The attribute is dropped, since that function can hand over any address |
| An animation value holding a `url()` that a browser cannot read, such as an unquoted `url(var(--x))` | The attribute is dropped only when a remote address is written in it or after it |
| A remote `href` or `xlink:href` on an SVG `image`, `use` or `feImage` | The attribute is dropped |
| A remote address in `src`, `srcset` (read as a browser splits it), `poster`, `background`, `data`, `action` or `formaction` | The attribute is dropped |
| An SMIL `to`, `from`, `by` or `values` holding an address with a scheme other than `data:`, or `//host`, as the value, one item of `values` or inside `url()`, whatever it animates | The attribute is dropped |
| `url(#id)`, embedded images in `src` and `srcset`, the address of a link, text that mentions an address, an animation value that is a number, a colour, `#id`, a `data:` URI or a relative path | Unchanged |
| The charts of a document that name a remote server, exported and opened from disk in a browser | No request reaches the server |
| A remote reference added to the finished file, opened from disk in a browser | The policy blocks it |

### Verification notes

- Method: test/core/export/htmlExport.test.ts (no script, embedded styles, tokens and width, KaTeX only with math, the images), test/session/htmlExport.test.ts (the file reads and the missing-image note), test/visual/capture_export_html.py (the file opened with JavaScript off, scenarios toolbar-navigation/v41 and v42).
- Method: test/core/export/htmlExport.test.ts (a disguised script URL is dropped: a tab inside the scheme, a leading control and the SMIL animation values; the safe values are kept).
- Method: test/core/export/htmlExport.test.ts (the policy and its place; a remote reference drops the attribute that holds it, one test per place; what stays; the guard reads hostile values in linear time), test/page/htmlExportRemote.test.ts (the exported file of charts that name a local HTTP server, and a reference planted after the guard, opened from disk in headless Chromium; skipped when no Chromium can start).
- Criteria: the pattern `<script|<link|@import|vscode-|javascript:| on[a-z]+=` has no match in the file.
- Criteria: opening the file makes no request to a server; each hostile value of 200,000 characters is read in less than 3 seconds of processor time.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-PREVIEW-018](../../strs/preview/StRS-MDOKFSTUDIO-PREVIEW-018.md): A writer shares one page as a self-contained HTML file
<!-- okf:links:end -->
