---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-036
uuid: 85100069-f1ba-490d-9bdd-0b03302f34fb
title: "A click on a diagram read from a file opens the file"
description: "When the writer clicks a diagram read from a file, Markdown OKF Studio
  SHALL open the file, or the source editor of the block with a plain click in edit
  mode."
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
  title: Reading mode follows the link
- id: S2
  title: Edit mode keeps the source editor
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/diagramFigures.ts
tested_in_files:
- test/page/diagramFileClick.test.ts
- test/page/drawioClick.test.ts
- test/page/excalidrawClick.test.ts
default_owner_email: gaetan@xeberon.net
---

## A click on a diagram read from a file opens the file

### Normative behavior

When the writer clicks a diagram read from a file, Markdown OKF Studio SHALL open the file, or the source editor of the block with a plain click in edit mode.

### Scenario S1 (nominal): Reading mode follows the link

- GIVEN a diagram read from a file, in the preview in reading mode
- WHEN the writer clicks the drawing
- THEN the file opens in the editor VS Code uses for it

### Scenario S2 (boundary): Edit mode keeps the source editor

| Click in edit mode | Outcome |
| --- | --- |
| plain click | the source editor of the block opens |
| Ctrl or Cmd click | the file opens |
| a diagram written in the page | the source editor of the block opens (no file) |

The click is the same for every kind of diagram read from a file (Mermaid, PlantUML, Vega-Lite, Vega, Excalidraw), drawn or not yet drawn, on the picture (`img` or `svg`) inside the link.

### Verification notes

- Method: test/page/diagramFileClick.test.ts (the link carries the navigation attribute through the sanitizer; reading and edit clicks, for a test kind and for the Mermaid, PlantUML and chart diagrams), test/page/excalidrawClick.test.ts and test/page/drawioClick.test.ts (the real runtime and the shipped drawer in Chromium: reading click, Ctrl+click and plain click in edit mode, for a drawing of a file and one written in the document); a click in a real VS Code window (reading mode, then edit mode, on a Mermaid diagram read from a file) is walked by the acceptance of path S3 of StRS-MDOKFSTUDIO-DIAG-007 (test/integration/acceptance/diagrams.acceptance.ts)
- Criteria: the file opens on a reading click and on Ctrl or Cmd click.

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-026: a click on a picture opens its source editor

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-007](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-007.md): A writer shows a diagram kept in its own file
<!-- okf:links:end -->
