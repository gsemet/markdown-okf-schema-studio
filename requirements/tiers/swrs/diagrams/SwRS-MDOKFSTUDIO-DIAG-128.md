---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-128
uuid: c103d896-1a92-4561-b510-5c4cdd3a814f
title: Exported diagrams are drawn in the theme of the file
description: When the exported page has Mermaid, PlantUML, Excalidraw, draw.io
  or Vega diagrams, the extension SHALL wait for the pending diagrams to draw,
  write each drawn Mermaid, PlantUML, Excalidraw or draw.io diagram as an image
  and each chart as inline SVG with its gradients referenced inside the file and
  no hover box or script, in the theme of the file, and write a diagram in error
  as its error box.
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TOOLBAR-014
scenarios:
- id: S1
  title: Drawn diagrams are exported as drawn
- id: S2
  title: Slow and failed diagrams
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/export/exportContent.ts
- src/page/modules/exportSnapshot.ts
tested_in_files:
- test/integration/exportHtml.test.ts
- test/page/chartCsp.test.ts
- test/page/diagramFileExport.test.ts
- test/page/drawioExport.test.ts
- test/page/drawioPage.test.ts
- test/page/modules/exportSnapshot.test.ts
- test/visual/capture_chart_theme.py
- test/visual/chartThemeScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## Exported diagrams are drawn in the theme of the file

### Normative behavior

When the exported page has Mermaid, PlantUML, Excalidraw, draw.io or Vega diagrams, the extension SHALL wait for the pending diagrams to draw, write each drawn Mermaid, PlantUML, Excalidraw or draw.io diagram as an image and each chart as the inline SVG of its live view, with every gradient reference local to the file (`url(#id)`) and no hover box and no script, in the theme of the file, and write a diagram in error as its error box.

### Scenario S1 (nominal): Drawn diagrams are exported as drawn

- GIVEN a page with a Mermaid, a PlantUML, an Excalidraw, a draw.io and a Vega diagram still drawing when Export is pressed
- WHEN the diagrams settle
- THEN the snapshot is taken after they settled, and the file holds each diagram as the picture the preview shows in the theme of the file; an Excalidraw drawing is its SVG data image with its fonts (data: URLs) inside, in the theme the preview showed (the dark filter when the preview was dark, none when it was light), with no reference outside the file; a draw.io drawing is its SVG data image as the preview drew it, in the theme the preview showed (the colours of the dark variant when the preview was dark), with no reference outside the file; a chart is its inline svg, and an area chart with a gradient fill keeps its gradient when the file is opened on its own, a heatmap keeps its legend gradient from the low end of its ramp to the accent, and a Sankey keeps the palette colours of its repaint

### Scenario S2 (boundary): Slow and failed diagrams

| Input | Outcome |
| --- | --- |
| A diagram still pending after 10 seconds | The export goes on with the page as it shows |
| A diagram in error | It is written as its error box |

### Verification notes

- Method: test/page/modules/exportSnapshot.test.ts (the wait for pending diagrams and the time limit, the gradient references of a chart rewritten to local ones), test/integration/exportHtml.test.ts (a Mermaid diagram exported by the real host), test/page/excalidrawExport.test.ts (a fence and a file drawing exported from a light and from a dark preview: the image is a data: SVG holding @font-face rules with data: URLs, the dark filter only from the dark preview, no reference outside the file), test/page/drawioExport.test.ts (the same for a draw.io drawing in a light and a dark preview, and a failed one exported with its source), test/page/drawioPage.test.ts (a theme change draws it again), test/page/chartCsp.test.ts (the snapshot of a real page with a gradient chart, built and opened on its own: inline svgs, local references defined in the file, the area painted with its gradient, no hover box, no script).
- Criteria: no diagram container with a pending render state is waited on past the limit; the exported Mermaid image is an SVG data image; no gradient reference of an exported chart keeps the URL of the page; the exported heatmap legend gradient starts at the ramp low end and ends at the accent; the exported Sankey has no default colour of Mermaid.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TOOLBAR-014](../../strs/toolbar-navigation/StRS-MDOKFSTUDIO-TOOLBAR-014.md): A writer shares one page as a self-contained HTML file
<!-- okf:links:end -->
