---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-040
uuid: 8ef08136-26fd-4158-9544-8732212429db
title: "A draw.io file with several pages draws the first or the page named"
description: "When a draw.io file holds several pages, Markdown OKF Studio SHALL draw
  the first page, or the page the page option of the drawio directive names by its
  name or 1-based number, and reject an unknown page with the list of the pages."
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
  title: The first page, or the page the option names
- id: S2
  title: The option reaches the figure as written
- id: S3
  title: A page that does not exist is rejected with the list
annotation_exemption: false
exemption_reason:
derived_by: []
default_owner_email: gaetan@xeberon.net
implemented_in_files:
- src/page/modules/drawioPreview.ts
tested_in_files:
- test/core/render/drawioForms.test.ts
- test/page/drawioPage.test.ts
- test/visual/drawioScenarios.ts
---

## A draw.io file with several pages draws the first or the page named

### Normative behavior

When a draw.io file holds several pages, Markdown OKF Studio SHALL draw the first page, or the page the page option of the drawio directive names by its name or 1-based number, and reject an unknown page with the list of the pages.

### Scenario S1 (nominal): The first page, or the page the option names

| Source | Page drawn |
| --- | --- |
| no `:page:` | the first page |
| `:page: Flow` | the page named "Flow"; the name wins over a number |
| `:page: 2` | the second page (numbers start at 1), when no page is named "2" |
| a page stored compressed (deflate and base64) | read and drawn like a plain one |
| a bare `<mxGraphModel>` with no `<mxfile>` around it | one page |

Each page of a file is drawn as its own picture, and only the chosen page is drawn.

### Scenario S2 (boundary): The option reaches the figure as written

- GIVEN a `{drawio}` directive with `:page:` (a name or a number) next to the shared options
- WHEN the figure is rendered
- THEN the value is on the diagram element as written, with the other options kept; a `{figure}` and an `{image}` take no `:page:`, so their first page shows; a fence has no option

### Scenario S3 (boundary): A page that does not exist is rejected with the list

| Source | Message in place of the drawing |
| --- | --- |
| `:page:` names no page, and is not the number of one | "The draw.io file has no page "X". Its pages: A, B, C." |
| a number past the last page | the same, with the number as written |
| an `<mxfile>` with no page | "Not a draw.io file: it has no page." |

### Verification notes

- Method: test/page/drawioPage.test.ts (the first page, by name and by number, a compressed page, a bare model, the unknown name and the number past the end with the list), test/core/render/drawioForms.test.ts (the option kept as written; none on a figure or an image)
- Criteria: the drawn picture is the one of the page the option names; the message of the table lists the pages in file order.
- Detail: the page option of the drawio directive names the page by its name or its 1-based number.

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-034: the options of a diagram
- SwRS-MDOKFSTUDIO-DIAG-041: the other reasons a diagram is not drawn

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-008](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-008.md): A writer reads a draw.io diagram in the page
<!-- okf:links:end -->
