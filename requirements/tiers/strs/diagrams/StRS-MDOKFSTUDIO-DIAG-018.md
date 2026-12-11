---
type: StRS
id: StRS-MDOKFSTUDIO-DIAG-018
uuid: 1c36e468-e455-4f7c-b59d-33839d1a5a97
title: A writer reads a draw.io diagram in the page
description: When a document holds a draw.io diagram, as a fence, a directive or
  an image link to a file, the Studio SHALL draw it in the page in the colours
  of the preview theme, with nothing fetched or executed, and show the message
  and the source when the diagram cannot be drawn.
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
depends_on:
- SwRS-MDOKFSTUDIO-DIAG-129
- SwRS-MDOKFSTUDIO-DIAG-134
- SwRS-MDOKFSTUDIO-DIAG-136
scenarios:
- id: S1
  title: Read a draw.io diagram in the page
- id: S2
  title: Pick one page of a file
- id: S3
  title: Know why a diagram is not drawn
user_need: A writer keeps a draw.io diagram in the document or next to it and
  reads it in the page, in the theme of the preview, without opening the draw.io
  editor.
derived_by:
- SwRS-MDOKFSTUDIO-DIAG-138
- SwRS-MDOKFSTUDIO-DIAG-139
- SwRS-MDOKFSTUDIO-DIAG-140
- SwRS-MDOKFSTUDIO-DIAG-141
- SwRS-MDOKFSTUDIO-DIAG-142
- SwRS-MDOKFSTUDIO-DIAG-144
default_owner_email: gaetan@xeberon.net
---

## A writer reads a draw.io diagram in the page

### Normative behavior

When a document holds a draw.io diagram, as a fence, a directive or an image link to a file, the Studio SHALL draw it in the page in the colours of the preview theme, with nothing fetched or executed, and show the message and the source when the diagram cannot be drawn.

### Preserved stakeholder intent

A writer keeps a draw.io diagram in the document or next to it and reads it in the page, in the theme of the preview, without opening the draw.io editor.

### Rationale and constraints

- The diagram is drawn by the draw.io viewer, shipped with the extension unedited together with its stencils; it is loaded only on a page that holds a draw.io diagram, and the page keeps its Content Security Policy: nothing is fetched and nothing of the file is run (SwRS-MDOKFSTUDIO-DIAG-139).
- A diagram kept in its own file, its options, its click and its redraw are the shared rules of SwRS-MDOKFSTUDIO-DIAG-134 to 137; draw.io adds a row to their tables and one option, `:page:`.
- The picture is transparent: the page colour a diagram saves is not drawn, the theme of the preview shows through (a limit of the first version).
- A broken diagram never loses the writer's text: the reason replaces the drawing and the source stays reachable.

### Use case diagram

```mermaid
sequenceDiagram
    actor W as Writer
    participant P as Preview page
    participant E as draw.io viewer
    W->>P: writes a drawio fence, a directive or an image link
    P->>E: the diagram text, the page and the theme
    alt the diagram is drawn
        E-->>P: a picture with no request and nothing run
        P-->>W: the diagram, in the colours of the theme
    else the text cannot be drawn
        P-->>W: the reason, with the source below it
    end
    W->>P: changes the theme or the text
    P-->>W: the diagram is drawn again
```

### Main paths

#### Path S1: Read a draw.io diagram in the page

1. A document holds a drawio fence, a `{drawio}` directive with a body or a path, or an image link to a `.drawio` file
   - SwRS-MDOKFSTUDIO-DIAG-138: a fence or a body is a figure that holds the XML
   - SwRS-MDOKFSTUDIO-DIAG-134: a path or an image link draws the file
2. The page draws the diagram
   - SwRS-MDOKFSTUDIO-DIAG-139: from the bundled shapes and stencils, no request, no violation, nothing of the file run
   - SwRS-MDOKFSTUDIO-DIAG-140: in the colours of the preview theme, and again when the theme or the text changes

#### Path S2: Pick one page of a file

1. The file holds several pages
   - SwRS-MDOKFSTUDIO-DIAG-141: the first page is drawn, or the page `:page:` names by its name or its number

#### Path S3: Know why a diagram is not drawn

1. The text is not a draw.io file, the page does not exist or is empty, or the viewer is missing
   - SwRS-MDOKFSTUDIO-DIAG-142: the reason replaces the drawing and the source panel shows
   - SwRS-MDOKFSTUDIO-DIAG-136: a file that is not read has its own text

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-DIAG-138](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-138.md): A drawio fence or a body directive is drawn as a figure
  - [SwRS-MDOKFSTUDIO-DIAG-139](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-139.md): The draw.io engine draws with its bundled shapes and stencils, no request, no violation, nothing from the file run
  - [SwRS-MDOKFSTUDIO-DIAG-140](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-140.md): A draw.io drawing follows the preview theme by its adaptiveColors and redraws on a change
  - [SwRS-MDOKFSTUDIO-DIAG-141](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-141.md): A draw.io file with several pages shows its first page and the page option picks one
  - [SwRS-MDOKFSTUDIO-DIAG-142](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-142.md): A broken draw.io source shows the message and its source
  - [SwRS-MDOKFSTUDIO-DIAG-144](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-144.md): A standalone page draws each diagram kind from its own inlined engine
- Depends on:
  - [SwRS-MDOKFSTUDIO-DIAG-129](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-129.md): A diagram renderer script loads only when the page holds a figure of its engine
  - [SwRS-MDOKFSTUDIO-DIAG-134](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-134.md): A diagram directive with a path and an image link draw a diagram file
  - [SwRS-MDOKFSTUDIO-DIAG-136](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-136.md): A diagram file is read under the include rules and a changed file redraws
<!-- okf:links:end -->
