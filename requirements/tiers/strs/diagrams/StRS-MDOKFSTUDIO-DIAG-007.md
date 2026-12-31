---
type: StRS
id: StRS-MDOKFSTUDIO-DIAG-007
uuid: ff6466dd-77f9-401a-93e9-2f68d23c0ebd
title: "A writer shows a diagram kept in its own file"
description: "When a document names a diagram file in a directive or an image link,
  Markdown OKF Studio SHALL draw the file in the page with the shared options, say
  why a file is not read, redraw it when the file changes, and open the file from
  a click."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
depends_on:
- SwRS-MDOKFSTUDIO-DIAG-028
scenarios:
- id: S1
  title: Show a diagram from a file
- id: S2
  title: Change what the figure looks like
- id: S3
  title: Find the file again
user_need: "A writer needs to keep a diagram in its own file and show it in the document
  like a picture with the options of a figure, so that the file can be found again
  from the page."
derived_by:
- SwRS-MDOKFSTUDIO-DIAG-033
- SwRS-MDOKFSTUDIO-DIAG-034
- SwRS-MDOKFSTUDIO-DIAG-035
- SwRS-MDOKFSTUDIO-DIAG-036
- SwRS-MDOKFSTUDIO-DIAG-042
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/diagrams.test.ts
accepted_in_files:
- test/integration/acceptance/diagrams.acceptance.ts
---

## A writer shows a diagram kept in its own file

### Normative behavior

When a document names a diagram file in a directive or an image link, Markdown OKF Studio SHALL draw the file in the page with the shared options, say why a file is not read, redraw it when the file changes, and open the file from a click.

### Preserved stakeholder intent

A writer keeps a diagram in its own file and shows it in the document as a picture: by a directive or an image link, with the options of a figure, a clear message when the file is not read, the figure drawn again when the file changes, and a click that leads back to the file.

### Rationale and constraints

- The rules are shared by every diagram kind; a kind adds a row to the tables of its requirements (Excalidraw, Mermaid, PlantUML, Vega-Lite and Vega each have theirs).
- A file is read under the include rules: the workspace (the document's folder in Restricted Mode), a size limit and a budget per render.
- An image link is drawn only when it stands alone in its paragraph; elsewhere it stays a link.

### Use case diagram

```mermaid
sequenceDiagram
    actor W as Writer
    participant P as Preview page
    participant F as Diagram file
    W->>P: writes a directive or an image link to a diagram file
    P->>F: read the file from the allowed folders
    alt file read
        P-->>W: the diagram, as a figure with the chosen options
    else refused or missing
        P-->>W: one text that says why
    end
    W->>F: changes the file
    P-->>W: the figure is drawn again
    W->>P: clicks the diagram
    alt on an element of a Mermaid or PlantUML file that takes a comment, in reading mode
        P-->>W: offers the comment, or opens the thread of the element
    else beside every element, or with Ctrl or Cmd
        P-->>W: the file opens
    end
```

### Main paths

#### Path S1: Show a diagram from a file

1. A document holds a directive with a path, or an image link to a diagram file
   - SwRS-MDOKFSTUDIO-DIAG-033: the file is drawn as a figure; the rules for an image link in a paragraph, a figure and a sentence
   - Option SwRS-MDOKFSTUDIO-DIAG-035 (refusal): a file outside the folders, missing or too large shows one text for the reason
2. The file changes or is created
   - SwRS-MDOKFSTUDIO-DIAG-035: the figure is drawn again with the new text

#### Path S2: Change what the figure looks like

1. The writer adds options to the directive
   - SwRS-MDOKFSTUDIO-DIAG-034: alt, width, align, caption, label and the options of the kind
2. The figure floats
   - SwRS-MDOKFSTUDIO-DIAG-034: the figure takes the width and the picture fills it

#### Path S3: Find the file again

1. The writer clicks the diagram
   - SwRS-MDOKFSTUDIO-DIAG-036: the file opens; in edit mode a plain click opens the source editor
   - Option SwRS-MDOKFSTUDIO-DIAG-036 (a box, an arrow or a group of a Mermaid or PlantUML file that takes a comment): in reading mode a click comments it or opens its thread; a click beside every element, or with Ctrl or Cmd, opens the file

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-DIAG-033](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-033.md): A diagram directive with a path or an image link draws the file
  - [SwRS-MDOKFSTUDIO-DIAG-034](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-034.md): A diagram has the shared options and the options of its kind
  - [SwRS-MDOKFSTUDIO-DIAG-035](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-035.md): A diagram file is read under the include rules and redrawn on change
  - [SwRS-MDOKFSTUDIO-DIAG-036](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-036.md): A click on a diagram read from a file opens the file
  - [SwRS-MDOKFSTUDIO-DIAG-042](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-042.md): Mermaid, PlantUML and chart diagrams share one figure markup
- Depends on:
  - [SwRS-MDOKFSTUDIO-DIAG-028](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-028.md): A diagram engine script loads only when the page holds its figure
<!-- okf:links:end -->
