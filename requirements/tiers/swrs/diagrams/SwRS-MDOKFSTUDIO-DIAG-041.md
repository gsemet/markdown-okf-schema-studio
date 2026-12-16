---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-041
uuid: 58ef8fee-5ff6-452f-9302-613d1b8fcefe
title: "A broken draw.io source shows the message and its source"
description: "When a draw.io source cannot be drawn, because it is not a draw.io file,
  has no usable page or names an unknown page, or the engine fails or is unavailable,
  Markdown OKF Studio SHALL show the reason in place of the drawing and show the source
  panel."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-008
scenarios:
- id: S1
  title: A source that cannot be drawn shows its reason and source
- id: S2
  title: The engine is unavailable
annotation_exemption: false
exemption_reason:
derived_by: []
default_owner_email: gaetan@xeberon.net
implemented_in_files:
- src/page/modules/drawioPreview.ts
- src/page/modules/drawioStructure.ts
tested_in_files:
- test/page/drawioCsp.test.ts
- test/page/drawioExport.test.ts
- test/page/drawioPage.test.ts
- test/page/modules/drawioStructure.test.ts
- test/visual/drawioScenarios.ts
---

## A broken draw.io source shows the message and its source

### Normative behavior

When a draw.io source cannot be drawn, because it is not a draw.io file, has no usable page or names an unknown page, or the engine fails or is unavailable, Markdown OKF Studio SHALL show the reason in place of the drawing and show the source panel.

### Scenario S1 (nominal): A source that cannot be drawn shows its reason and source

| Source | Message in place of the drawing |
| --- | --- |
| text that is not XML | "Not a draw.io file: " with the first certain mistake (the text does not start with an XML element) |
| XML that is not closed (an element, a tag, a comment or a CDATA section) | "Not a draw.io file: " with what is not closed |
| an end tag that closes nothing or another element | "Not a draw.io file: the end tag </x> does not close <y>." |
| XML whose root is not `mxfile` or `mxGraphModel` | "Not a draw.io file: the root element is X." |
| an `mxfile` with no page | "Not a draw.io file: it has no page." |
| a page that does not exist | "The draw.io file has no page "X". Its pages: A, B." (SwRS-MDOKFSTUDIO-DIAG-040) |
| a compressed page that cannot be read | "The draw.io page "X" could not be read" with the reason |
| a page with no cell to draw | "The draw.io page "X" is empty." |

In each case the figure shows `div.myst-diagram-error` with the message, the source panel is shown, and the other diagrams of the page are drawn. A failed diagram is exported with its source (SwRS-MDOKFSTUDIO-DIAG-027). The structure check runs before the engine reads the text, so a text that is not well-formed never reaches the engine's own error document.

### Scenario S2 (failure): The engine is unavailable

| Event | Outcome |
| --- | --- |
| the drawer script is missing, empty or not served | each draw.io figure shows "The draw.io renderer is not available. Its source remains available below." at once, with its source |
| the page has loaded and no draw.io drawer registered | the same, at once |

### Verification notes

- Method: test/page/drawioPage.test.ts (each row of the first table in a real page, beside a diagram that is drawn; the three ways the script is not there), test/page/modules/drawioStructure.test.ts (the structure check), test/page/drawioCsp.test.ts (the reasons in the page's own policy), test/page/drawioExport.test.ts (a failed figure exported with its source)
- Method: test/visual (the diagrams scenario: a broken file and an unknown page, cream and dark)
- Criteria: the message and the source are visible; no timer is waited for.

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-032: the same rules for an Excalidraw scene
- SwRS-MDOKFSTUDIO-DIAG-040: the pages of a file

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-008](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-008.md): A writer reads a draw.io diagram in the page
<!-- okf:links:end -->
