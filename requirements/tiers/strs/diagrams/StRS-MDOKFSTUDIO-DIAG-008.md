---
type: StRS
id: StRS-MDOKFSTUDIO-DIAG-008
uuid: 1c36e468-e455-4f7c-b59d-33839d1a5a97
title: "A writer reads a draw.io diagram in the page"
description: "When a document holds a draw.io diagram, as a fence, directive or image
  link, Markdown OKF Studio SHALL draw it in the page in the preview theme colours
  with nothing fetched or executed, and show the message and the source when it cannot
  be drawn."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
depends_on:
- SwRS-MDOKFSTUDIO-DIAG-028
- SwRS-MDOKFSTUDIO-DIAG-033
- SwRS-MDOKFSTUDIO-DIAG-035
scenarios:
- id: S1
  title: Read a draw.io diagram in the page
- id: S2
  title: Pick one page of a file
- id: S3
  title: Know why a diagram is not drawn
user_need: "A writer needs to keep a draw.io diagram in the document or next to it,
  so that it reads in the page in the theme of the preview without opening the draw.io
  editor."
derived_by:
- SwRS-MDOKFSTUDIO-DIAG-037
- SwRS-MDOKFSTUDIO-DIAG-038
- SwRS-MDOKFSTUDIO-DIAG-039
- SwRS-MDOKFSTUDIO-DIAG-040
- SwRS-MDOKFSTUDIO-DIAG-041
- SwRS-MDOKFSTUDIO-DIAG-043
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/diagrams.test.ts
accepted_in_files:
- test/integration/acceptance/diagrams.acceptance.ts
- test/integration/acceptance/diagrams.vsix.acceptance.ts
---

## A writer reads a draw.io diagram in the page

### Normative behavior

When a document holds a draw.io diagram, as a fence, directive or image link, Markdown OKF Studio SHALL draw it in the page in the preview theme colours with nothing fetched or executed, and show the message and the source when it cannot be drawn.

### Preserved stakeholder intent

A writer keeps a draw.io diagram in the document or next to it and reads it in the page, in the theme of the preview, without opening the draw.io editor.

### Rationale and constraints

- The diagram is drawn by the draw.io viewer, shipped with the extension unedited together with its stencils; it is loaded only on a page that holds a draw.io diagram, and the page keeps its Content Security Policy: nothing is fetched and nothing of the file is run (SwRS-MDOKFSTUDIO-DIAG-038).
- A diagram kept in its own file, its options, its click and its redraw are the shared rules of SwRS-MDOKFSTUDIO-DIAG-033 to 036; draw.io adds a row to their tables and one option, `:page:`.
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
   - SwRS-MDOKFSTUDIO-DIAG-037: a fence or a body is a figure that holds the XML
   - SwRS-MDOKFSTUDIO-DIAG-033: a path or an image link draws the file
2. The page draws the diagram
   - SwRS-MDOKFSTUDIO-DIAG-038: from the bundled shapes and stencils, no request, no violation, nothing of the file run
   - SwRS-MDOKFSTUDIO-DIAG-039: in the colours of the preview theme, and again when the theme or the text changes

#### Path S2: Pick one page of a file

1. The file holds several pages
   - SwRS-MDOKFSTUDIO-DIAG-040: the first page is drawn, or the page `:page:` names by its name or its number

#### Path S3: Know why a diagram is not drawn

1. The text is not a draw.io file, the page does not exist or is empty, or the viewer is missing
   - SwRS-MDOKFSTUDIO-DIAG-041: the reason replaces the drawing and the source panel shows
   - SwRS-MDOKFSTUDIO-DIAG-035: a file that is not read has its own text

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-DIAG-037](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-037.md): A drawio fence or a body directive is drawn as a figure
  - [SwRS-MDOKFSTUDIO-DIAG-038](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-038.md): The draw.io engine draws from bundled shapes with nothing fetched
  - [SwRS-MDOKFSTUDIO-DIAG-039](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-039.md): A draw.io drawing follows the preview theme and redraws on change
  - [SwRS-MDOKFSTUDIO-DIAG-040](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-040.md): A draw.io file with several pages draws the first or the page named
  - [SwRS-MDOKFSTUDIO-DIAG-041](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-041.md): A broken draw.io source shows the message and its source
  - [SwRS-MDOKFSTUDIO-DIAG-043](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-043.md): A standalone page draws each diagram kind from its own inlined engine
- Depends on:
  - [SwRS-MDOKFSTUDIO-DIAG-028](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-028.md): A diagram engine script loads only when the page holds its figure
  - [SwRS-MDOKFSTUDIO-DIAG-033](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-033.md): A diagram directive with a path or an image link draws the file
  - [SwRS-MDOKFSTUDIO-DIAG-035](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-035.md): A diagram file is read under the include rules and redrawn on change
<!-- okf:links:end -->
