---
type: SwRS
id: SwRS-MDOKFSTUDIO-DIAG-036
uuid: 85100069-f1ba-490d-9bdd-0b03302f34fb
title: "A click on a diagram read from a file opens the file"
description: "When the writer clicks a diagram read from a file, Markdown OKF Studio
  SHALL open the file, or the source editor of the block with a plain click in edit
  mode, except for a plain click in reading mode on an element of the diagram that
  takes a comment or has a thread, which goes to that element."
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
- id: S3
  title: A click on an element of a diagram of a file
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/render/diagramFigures.ts
- src/page/modules/diagramPick.ts
tested_in_files:
- test/page/diagramFileClick.test.ts
- test/page/diagramPickInChromium.test.ts
- test/page/drawioClick.test.ts
- test/page/excalidrawClick.test.ts
- test/page/plantUmlFileInChromium.test.ts
default_owner_email: gaetan@xeberon.net
---

## A click on a diagram read from a file opens the file

### Normative behavior

When the writer clicks a diagram read from a file, Markdown OKF Studio SHALL open the file, or the source editor of the block with a plain click in edit mode, except for a plain click in reading mode on an element of the diagram that takes a comment or has a thread, which goes to that element.

### Scenario S1 (nominal): Reading mode follows the link

- GIVEN a diagram read from a file, in the preview in reading mode
- WHEN the writer clicks the drawing where no element takes a comment or has a thread: beside every element, on a diagram with no element to name (another diagram kind, another Mermaid or PlantUML type, or a drawing of a PlantUML JAR without the element information), with comments hidden or turned off, or anywhere with Ctrl or Cmd
- THEN the file opens in the editor VS Code uses for it

### Scenario S2 (boundary): Edit mode keeps the source editor

| Click in edit mode | Outcome |
| --- | --- |
| plain click | the source editor of the block opens |
| Ctrl or Cmd click | the file opens |
| a diagram written in the page | the source editor of the block opens (no file) |

The click is the same for every kind of diagram read from a file (Mermaid, PlantUML, Vega-Lite, Vega, Excalidraw), drawn or not yet drawn, on the picture (`img` or `svg`) inside the link, but for the elements of S3, which only a Mermaid or PlantUML box-and-arrow diagram has.

### Scenario S3 (boundary): A click on an element of a diagram of a file

In reading mode, on a drawn Mermaid or PlantUML box-and-arrow diagram read from a `.mmd` or `.puml` file, with comments shown:

| Click | Outcome |
| --- | --- |
| a plain click on an element without a thread, where a comment is offered (SwRS-MDOKFSTUDIO-REVIEW-091) | the element is picked and the file does not open |
| a plain click on an element with a thread, or on a highlight | the popover of the thread opens and the file does not (SwRS-MDOKFSTUDIO-REVIEW-010) |
| a plain click beside every element | the file opens |
| a plain click on an element without a thread and without highlight, where nothing is offered (a block editor or a comment box open, blocks selected, a save in flight, a Studio that is read-only) | the file opens |
| a Ctrl or Cmd click, on an element, a highlight or beside them | the file opens |
| a double-click on a box or a labelled arrow of a `.mmd` diagram whose text can be edited (SwRS-MDOKFSTUDIO-EDIT-143) | its first click does as a plain click on that element, then the field opens and the file does not |

### Verification notes

- Method: test/page/diagramPickInChromium.test.ts and test/page/plantUmlFileInChromium.test.ts (S3), test/page/diagramFileClick.test.ts (the link carries the navigation attribute through the sanitizer; reading and edit clicks, for a test kind and for the Mermaid, PlantUML and chart diagrams), test/page/excalidrawClick.test.ts and test/page/drawioClick.test.ts (the real runtime and the shipped drawer in Chromium: reading click, Ctrl+click and plain click in edit mode, for a drawing of a file and one written in the document); clicks in a real VS Code window are walked by the acceptance of path S3 of StRS-MDOKFSTUDIO-DIAG-007 (test/integration/acceptance/diagrams.acceptance.ts): reading mode, then edit mode, on a Mermaid diagram read from a file; then, in reading mode, on a PlantUML diagram read from a `.puml` file, a click on an element (a comment is offered and the file does not open) and a click beside the elements (the file opens)
- Criteria: the file opens on a reading click and on Ctrl or Cmd click.

### Related requirements

- SwRS-MDOKFSTUDIO-DIAG-026: a click on a picture opens its source editor
- SwRS-MDOKFSTUDIO-EDIT-143: the double-click that edits the text of an element of a `.mmd` diagram

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-DIAG-007](../../strs/diagrams/StRS-MDOKFSTUDIO-DIAG-007.md): A writer shows a diagram kept in its own file
<!-- okf:links:end -->
