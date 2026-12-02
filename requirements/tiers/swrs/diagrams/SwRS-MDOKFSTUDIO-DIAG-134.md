---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-134
uuid: be71f164-22ba-43a6-87fb-aaf6a252b33e
title: A diagram directive with a path and an image link draw a diagram file
description: When a document holds a diagram directive with a file path or an
  image link to a diagram file, the extension SHALL render a diagram figure that
  holds the text of the file, drawn like a diagram written in the page.
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-017
scenarios:
- id: S1
  title: A path or an image link draws the file
- id: S2
  title: Where an image link is drawn
- id: S3
  title: A document included from another folder
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/diagramFigures.ts
tested_in_files:
- test/core/render/diagramFigures.test.ts
- test/core/render/drawioForms.test.ts
- test/core/render/excalidrawForms.test.ts
default_owner_email: gaetan@xeberon.net
---

## A diagram directive with a path and an image link draw a diagram file

### Normative behavior

When a document holds a diagram directive with a file path or an image link to a diagram file, the extension SHALL render a diagram figure that holds the text of the file, drawn like a diagram written in the page.

### Scenario S1 (nominal): A path or an image link draws the file

| Kind | Forms |
| --- | --- |
| Excalidraw | directive `{excalidraw} path.excalidraw`; an image link to a `.excalidraw` file; `{figure} path.excalidraw` and `{image} path.excalidraw` |
| draw.io | directive `{drawio} path.drawio`; an image link to a `.drawio` file; `{figure} path.drawio` and `{image} path.drawio` |

A file form renders the figure of SwRS-MDOKFSTUDIO-DIAG-130 whose diagram element sits inside a link `a.myst-diagram-file` to the file, carries `data-diagram-file` with the written path, and holds the text of the file. The file is a dependency of the document. The link text of an image is the alt text of the drawing.

### Scenario S2 (boundary): Where an image link is drawn

| Image link | Outcome |
| --- | --- |
| alone in its paragraph | drawn as a figure |
| the picture of a `{figure}` or `{image}` | drawn; `{figure}` keeps its caption, number, label and alignment in one figure element |
| inside a sentence | stays an ordinary link, with the warning "An Excalidraw image link is drawn only when it is alone in its paragraph." (for draw.io, "A draw.io image link is drawn only when it is alone in its paragraph.") |
| ending in the kind's plain image suffix (`.excalidraw.svg`, `.excalidraw.png`, `.drawio.svg`, `.drawio.png`) | a plain image, as without the kind |
| a `.dio` file | not a file of the draw.io kind; an ordinary link |
| absolute, URL, rooted, with query or fragment | not a diagram file; unchanged |

### Scenario S3 (boundary): A document included from another folder

- GIVEN a diagram file form in a document brought in by an include directive from another folder
- WHEN the figure is rendered
- THEN the file is read next to the included document and the link of the figure leads to that same file

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-136: the read of the file
- SwRS-MDOKFSTUDIO-DIAG-137: the click on the figure

### Verification notes

- Method: test/core/render/excalidrawForms.test.ts, test/core/render/drawioForms.test.ts (the same rows with the draw.io kind), test/core/render/diagramFigures.test.ts (forms and image link rules with a registered kind), test/core/render/diagramKinds.test.ts
- Criteria: the markup of the table; the plain-image forms render as on a build without the kind.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-017](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-017.md): A writer shows a diagram kept in its own file
<!-- okf:links:end -->
