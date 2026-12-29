---
type: StRS
id: StRS-MDOKFSTUDIO-DIAG-006
uuid: 66eb51a5-33ed-4959-80d8-3626f3a4095a
title: "A writer reads an Excalidraw drawing in the page"
description: "When a document holds an Excalidraw drawing, as a fence, directive or
  image link, Markdown OKF Studio SHALL draw it in the page in the preview theme colours
  with nothing fetched or executed, and show the message and the source when the scene
  cannot be drawn."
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
  title: Read a drawing written in the document
- id: S2
  title: Read a drawing kept in its own file
- id: S3
  title: See why a drawing cannot be drawn
user_need: "A writer needs to keep an Excalidraw drawing in the document or next to
  it, so that it reads in the page in the theme of the preview without opening an
  editor."
derived_by:
- SwRS-MDOKFSTUDIO-DIAG-029
- SwRS-MDOKFSTUDIO-DIAG-030
- SwRS-MDOKFSTUDIO-DIAG-031
- SwRS-MDOKFSTUDIO-DIAG-032
- SwRS-MDOKFSTUDIO-DIAG-043
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/diagrams.test.ts
accepted_in_files:
- test/integration/acceptance/diagrams.acceptance.ts
- test/integration/acceptance/diagrams.vsix.acceptance.ts
---

## A writer reads an Excalidraw drawing in the page

### Normative behavior

When a document holds an Excalidraw drawing, as a fence, directive or image link, Markdown OKF Studio SHALL draw it in the page in the preview theme colours with nothing fetched or executed, and show the message and the source when the scene cannot be drawn.

### Preserved stakeholder intent

A writer keeps an Excalidraw drawing in the document (a fence or a directive with the scene in its body) or next to it (a `.excalidraw` file named by a directive or an image link) and reads it in the page, in the theme of the preview, with no editor to open.

### Rationale and constraints

- Nothing is fetched or executed: the page keeps its content security policy, the fonts are bundled in the extension, and the drawing is a picture the page cannot script.
- The drawing follows the preview theme and its background is transparent.
- Links set on elements of a scene are not clickable, and text in a drawing cannot be selected (the drawing is a picture).
- CJK text uses a system font of the viewer: the CJK font of Excalidraw is not bundled.

### Use case diagram

```mermaid
sequenceDiagram
    actor W as Writer
    participant P as Preview page
    participant F as Drawing file
    W->>P: previews a document with an excalidraw fence
    P-->>W: the drawing, in the colours of the theme
    W->>P: previews a document that names a .excalidraw file
    P->>F: read the file from the allowed folders
    P-->>W: the drawing, as a link to the file
    W->>P: previews a broken scene
    P-->>W: the reason and the source of the scene
```

### Main paths

#### Path S1: Read a drawing written in the document

1. A document holds an excalidraw fence or a `{excalidraw}` directive with the scene in its body
   - SwRS-MDOKFSTUDIO-DIAG-029: the block becomes a drawing figure with a hidden source panel
2. The page has an Excalidraw figure
   - SwRS-MDOKFSTUDIO-DIAG-028: the engine script loads with the figure
3. The drawing is made
   - SwRS-MDOKFSTUDIO-DIAG-030: a picture with its fonts embedded, nothing fetched, no worker
   - SwRS-MDOKFSTUDIO-DIAG-031: in the colours of the theme, drawn again when the theme or the scene changes

#### Path S2: Read a drawing kept in its own file

1. A document names a `.excalidraw` file in a directive or an image link
   - SwRS-MDOKFSTUDIO-DIAG-033: the file is drawn like a fence, inside a link to the file
   - Option SwRS-MDOKFSTUDIO-DIAG-035 (refusal): a file that is not read shows one text for the reason
2. The drawing is shown
   - SwRS-MDOKFSTUDIO-DIAG-030: a picture with its fonts embedded
   - SwRS-MDOKFSTUDIO-DIAG-031: in the colours of the theme

#### Path S3: See why a drawing cannot be drawn

1. A document holds a scene that is not JSON, not a scene, empty, or that the engine refuses
   - SwRS-MDOKFSTUDIO-DIAG-032: the reason shows in place of the drawing and the source panel is shown
2. The engine script is missing or fails to load
   - SwRS-MDOKFSTUDIO-DIAG-032: the drawing shows as unavailable, with its source

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-DIAG-029](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-029.md): An excalidraw fence or a body directive is drawn as a figure
  - [SwRS-MDOKFSTUDIO-DIAG-030](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-030.md): The Excalidraw engine draws with bundled fonts and no outside request
  - [SwRS-MDOKFSTUDIO-DIAG-031](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-031.md): An Excalidraw drawing follows the preview theme and redraws on change
  - [SwRS-MDOKFSTUDIO-DIAG-032](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-032.md): A broken Excalidraw scene shows the message and its source
  - [SwRS-MDOKFSTUDIO-DIAG-043](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-043.md): A standalone page draws each diagram kind from its own inlined engine
- Depends on:
  - [SwRS-MDOKFSTUDIO-DIAG-028](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-028.md): A diagram engine script loads only when the page holds its figure
  - [SwRS-MDOKFSTUDIO-DIAG-033](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-033.md): A diagram directive with a path or an image link draws the file
  - [SwRS-MDOKFSTUDIO-DIAG-035](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-035.md): A diagram file is read under the include rules and redrawn on change
<!-- okf:links:end -->
