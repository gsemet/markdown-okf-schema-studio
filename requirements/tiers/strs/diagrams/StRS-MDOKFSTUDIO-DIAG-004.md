---
type: StRS
id: StRS-MDOKFSTUDIO-DIAG-004
uuid: 3b309e6b-538b-49b1-ba2b-aaf1e6c1c800
title: "A writer includes local files and PUML files in PlantUML diagrams"
description: "When a bundled-engine diagram includes local files, or a document references
  a PlantUML file by directive or image link, Markdown OKF Studio SHALL read them
  under the workspace rules, draw the assembled diagram, redraw it when the files
  change, stop at fixed limits and explain why a file cannot be read."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Include a local file in a diagram
- id: S2
  title: Keep a diagram in a PUML file
user_need: "A writer needs to split a diagram into include files or keep it in a separate
  puml file, so that the preview shows the assembled picture and follows edits to
  those files."
derived_by:
- SwRS-MDOKFSTUDIO-DIAG-009
- SwRS-MDOKFSTUDIO-DIAG-010
- SwRS-MDOKFSTUDIO-DIAG-011
- SwRS-MDOKFSTUDIO-DIAG-012
- SwRS-MDOKFSTUDIO-DIAG-013
- SwRS-MDOKFSTUDIO-DIAG-014
- SwRS-MDOKFSTUDIO-DIAG-015
default_owner_email: gaetan@xeberon.net
supersedes: []
tested_in_files:
- test/walks/diagrams.test.ts
accepted_in_files:
- test/integration/acceptance/diagrams.acceptance.ts
---

## A writer includes local files and PUML files in PlantUML diagrams

### Normative behavior

When a bundled-engine diagram includes local files, or a document references a PlantUML file by directive or image link, Markdown OKF Studio SHALL read them under the workspace rules, draw the assembled diagram, redraw it when the files change, stop at fixed limits and explain why a file cannot be read.

### Preserved stakeholder intent

Writers who split diagrams into files expect the preview to assemble them, follow their edits and not read anything it should not. Writers who store diagrams in `.puml` files expect to reference them from a document and see them drawn, with clear messages when a file cannot be used.

### Rationale and constraints

- Includes: a local `!include`, `!include_many`, `!include_once` or `!includesub` is read through the extension. A top-level include resolves next to the document, or next to the `.puml` file of a `{uml}` diagram; a nested include resolves next to the including file. No network request is made.
- The host answers only a well-formed request (file name non-blank and at most 4096 characters) for the current document; a page one render behind is still answered. It follows the `{include}` rules: URLs and library names are never read, and a trusted workspace serves the workspace while Restricted Mode serves only the document's folder and below.
- An answer is matched to its request; a refusal, a 10 s timeout or a missing host connection shows its reason in the diagram. A diagram includes at most 8 files deep, 64 files, and 1 MiB of text in all; an include cycle stops with a message naming the file.
- When a file the engine read changes on disk, the diagrams that read files are drawn again, after an open block editor closes. The remembered files are bounded at 1024 and cleared when the preview follows another document. A diagram in an included document and a `{uml}` file resolve their own includes next to that file.
- PUML files: `{uml} path.puml`, a body-less `{plantuml} path.puml` and an image link `![alt](path.puml)` alone in its paragraph draw the diagram stored in that file, with the options of every diagram figure (`:alt:`, `:width:`, `:align:`, `:caption:`, `:label:`), the caption shown under the figure; its text is the diagram and the expandable source when it fails to render. The file is a render dependency: editing it re-renders the preview. With the JAR option the JAR receives the file text.
- A file that cannot be read is replaced by a message and one warning in the status line: not found (and watched, so the diagram appears once the file is created), outside the workspace (or the document's folder in Restricted Mode), an absolute path or URL ("must be a relative path"), or too large. An include cycle is an engine-side include message and posts no status-line warning. Known issue: the "budget exhausted" message is not triggered by any test in this scope; the "too large" messages are.

### Use case diagram

```mermaid
sequenceDiagram
    actor W as Writer
    participant P as Preview page
    participant H as Extension host
    participant F as Local file
    P->>H: ask for the included file
    alt allowed and no cycle
        H->>F: read
        F-->>H: file text
        H-->>P: file text
        P-->>W: assembled picture
    else refused
        H-->>P: reason
        P-->>W: message on the diagram
    end
    W->>F: changes the included file
    F-->>H: change on disk
    H->>P: draw again the diagrams that read files
```

### Main paths

#### Path S1: Include a local file in a diagram

1. A diagram includes a local file
   - SwRS-MDOKFSTUDIO-DIAG-010: the page asks the extension for the file and draws the diagram with the text it returns
   - Option SwRS-MDOKFSTUDIO-DIAG-010 (refusal): a refused include gives its reason to the engine once
   - Option SwRS-MDOKFSTUDIO-DIAG-013 (refusal): a name that is never read is refused with a reason
   - Option SwRS-MDOKFSTUDIO-DIAG-014 (refusal): an include cycle stops with a reason on the diagram
2. The assembled picture is drawn
   - SwRS-MDOKFSTUDIO-DIAG-012: the included file changes on disk and the page draws the diagrams that read files again
   - Option SwRS-MDOKFSTUDIO-DIAG-012 (boundary): while a block editor is open the message is sent after it closes
3. The diagram is drawn again with the new file text

#### Path S2: Keep a diagram in a PUML file

1. A uml directive or an image link names a PUML file
   - SwRS-MDOKFSTUDIO-DIAG-015: the preview renders the diagram stored in the file
   - Option SwRS-MDOKFSTUDIO-DIAG-015 (refusal): a missing file shows a message in place of the diagram
2. The diagram of the file is drawn

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-DIAG-009](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-009.md): Built-in pictures are kept by source and drawn one at a time
  - [SwRS-MDOKFSTUDIO-DIAG-010](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-010.md): A PlantUML include is read through the host and refusals are shown
  - [SwRS-MDOKFSTUDIO-DIAG-011](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-011.md): The host accepts only well-formed include requests
  - [SwRS-MDOKFSTUDIO-DIAG-012](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-012.md): Served include files are watched and redraw their diagrams
  - [SwRS-MDOKFSTUDIO-DIAG-013](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-013.md): The host reads an include only next to the including file
  - [SwRS-MDOKFSTUDIO-DIAG-014](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-014.md): Includes nest at most 8 deep, 64 files and 1 MiB
  - [SwRS-MDOKFSTUDIO-DIAG-015](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-015.md): A uml directive renders a PUML file as a render dependency
<!-- okf:links:end -->
