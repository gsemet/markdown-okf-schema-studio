---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-033
uuid: be71f164-22ba-43a6-87fb-aaf6a252b33e
title: "A diagram directive with a path or an image link draws the file"
description: "When a document holds a diagram directive with a file path, or an image
  link to a diagram file, Markdown OKF Studio SHALL render a diagram figure that holds
  the text of the file, drawn like a diagram written in the page."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-DIAG-007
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
- src/core/render/chartData.ts
- src/core/render/diagramFigures.ts
- src/core/render/diagramKinds.ts
tested_in_files:
- test/core/preview/diagramSourcePanelStyles.test.ts
- test/core/render/diagramFigures.test.ts
- test/core/render/diagramFileJar.test.ts
- test/core/render/diagramKindsNested.test.ts
- test/core/render/diagramKindsShipped.test.ts
- test/core/render/drawioForms.test.ts
- test/core/render/excalidrawForms.test.ts
- test/page/diagramFileErrors.test.ts
- test/visual/diagramFileScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## A diagram directive with a path or an image link draws the file

### Normative behavior

When a document holds a diagram directive with a file path, or an image link to a diagram file, Markdown OKF Studio SHALL render a diagram figure that holds the text of the file, drawn like a diagram written in the page.

### Scenario S1 (nominal): A path or an image link draws the file

| Kind | Forms |
| --- | --- |
| Mermaid | directive `{mermaid} path.mmd`; an image link to a `.mmd` file; `{figure} path.mmd` and `{image} path.mmd` |
| PlantUML | directive `{uml} path.puml` or `{plantuml} path.puml` with no body; an image link to a `.puml` file; `{figure} path.puml` and `{image} path.puml` |
| Vega-Lite | directive `{vega-lite} path.vl.json`; an image link to a `.vl.json` file; `{figure} path.vl.json` and `{image} path.vl.json` |
| Vega | directive `{vega} path.vg.json`; an image link to a `.vg.json` file; `{figure} path.vg.json` and `{image} path.vg.json` |
| Excalidraw | directive `{excalidraw} path.excalidraw`; an image link to a `.excalidraw` file; `{figure} path.excalidraw` and `{image} path.excalidraw` |
| draw.io | directive `{drawio} path.drawio`; an image link to a `.drawio` file; `{figure} path.drawio` and `{image} path.drawio` |

A file form renders the figure of SwRS-MDOKFSTUDIO-DIAG-029 whose diagram element sits inside a link `a.myst-diagram-file` to the file, carries `data-diagram-file` with the written path, and holds the text of the file. The file is a dependency of the document. The link text of an image is the alt text of the drawing. A Mermaid, PlantUML or chart file is read once, by the same read as an Excalidraw file; the text of a PlantUML file is also the source of its figure. A PlantUML file names itself as the base of its `!include` lines (`data-plantuml-file` and `data-plantuml-base`); a chart file reads its data files next to the chart file (SwRS-MDOKFSTUDIO-DIAG-021).

### Scenario S2 (boundary): Where an image link is drawn

| Image link | Outcome |
| --- | --- |
| alone in its paragraph | drawn as a figure |
| the picture of a `{figure}` or `{image}` | drawn; `{figure}` keeps its caption, number, label and alignment in one figure element |
| inside a sentence | stays an ordinary link, with the warning "A <label> image link is drawn only when it is alone in its paragraph." (label "Mermaid", "PlantUML", "Chart", "Excalidraw" or "draw.io", with the article that fits it) |
| ending in the kind's plain image suffix (`.excalidraw.svg`, `.excalidraw.png`, `.drawio.svg`, `.drawio.png`) | a plain image, as without the kind |
| a `.dio` file | not a file of the draw.io kind; an ordinary link |
| a plain `.json` file (not `.vl.json` nor `.vg.json`) | a plain image; no chart |
| absolute, URL, rooted, with query or fragment | not a diagram file; unchanged |

### Scenario S3 (boundary): A document included from another folder

- GIVEN a diagram file form in a document brought in by an include directive from another folder
- WHEN the figure is rendered
- THEN the file is read next to the included document and the link of the figure leads to that same file

A PlantUML file form in such a document also takes the file as the base of its includes (SwRS-MDOKFSTUDIO-DIAG-015 S8).

### Verification notes

- Method: test/core/render/excalidrawForms.test.ts, test/core/render/drawioForms.test.ts (the same rows with the draw.io kind), test/core/render/diagramFigures.test.ts (forms and image link rules with a registered kind), test/core/render/diagramKinds.test.ts, test/core/render/diagramKindsShipped.test.ts (the forms and the image link rules for Mermaid, PlantUML, Vega-Lite and Vega), test/visual/diagramFileScenarios.ts (a Mermaid directive, a PlantUML image link and a chart in both forms drawn in the preview)
- Criteria: the markup of the table; the plain-image forms render as on a build without the kind.

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-035: the read of the file
- SwRS-MDOKFSTUDIO-DIAG-036: the click on the figure
- SwRS-MDOKFSTUDIO-DIAG-042: the same figures when the text is written in the page

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-007](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-007.md): A writer shows a diagram kept in its own file
<!-- okf:links:end -->
