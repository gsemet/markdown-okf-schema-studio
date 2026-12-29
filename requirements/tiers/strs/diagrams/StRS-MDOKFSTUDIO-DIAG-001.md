---
type: StRS
id: StRS-MDOKFSTUDIO-DIAG-001
uuid: 8ae298a6-34f0-41a8-ba23-ac30c4ca6f9e
title: "A writer reads and inserts Mermaid diagrams that follow the theme"
description: "When a writer previews a Mermaid fence or directive, or picks Mermaid
  in the palette or slash menu, Markdown OKF Studio SHALL draw the diagram in the
  preview theme colours at the content width, keep its source if it fails, show the
  parser reason on demand, and insert a starter flowchart."
project: markdown-okf-schema-studio
scope: diagrams
req_lifecycle: approved
status: stable
approved_by: gaetan@xeberon.net
approved_at: '2026-12-17T22:30:00+01:00'
verified:
  by: human:gaetan@xeberon.net
  at: '2026-12-17T22:30:00+01:00'
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Insert a diagram and read it
- id: S2
  title: Break a diagram
user_need: "A writer needs to put a Mermaid diagram in a document, or insert one in
  a single step, so that the drawn diagram shows in the preview in the colours of
  the theme."
derived_by:
- SwRS-MDOKFSTUDIO-DIAG-001
- SwRS-MDOKFSTUDIO-DIAG-002
- SwRS-MDOKFSTUDIO-DIAG-003
- SwRS-MDOKFSTUDIO-DIAG-004
- SwRS-MDOKFSTUDIO-DIAG-005
- SwRS-MDOKFSTUDIO-DIAG-028
- SwRS-MDOKFSTUDIO-DIAG-043
- SwRS-MDOKFSTUDIO-DIAG-045
- SwRS-MDOKFSTUDIO-DIAG-046
default_owner_email: gaetan@xeberon.net
supersedes: []
tested_in_files:
- test/walks/diagrams.test.ts
accepted_in_files:
- test/integration/acceptance/diagrams.acceptance.ts
---

## A writer reads and inserts Mermaid diagrams that follow the theme

### Normative behavior

When a writer previews a Mermaid fence or directive, or picks Mermaid in the palette or slash menu, Markdown OKF Studio SHALL draw the diagram in the preview theme colours at the content width, keep its source if it fails, show the parser reason on demand, and insert a starter flowchart.

### Preserved stakeholder intent

Writers expect a Mermaid diagram written in a fence or a directive to appear as a picture in the preview with the text still reachable. Readers expect diagrams to look like part of the page in every preview theme, with every label legible. Writers expect typing, saving or an outside change not to make every diagram flash or vanish. They expect a clear, non-destructive signal when a diagram does not parse, and a valid starting diagram from the edit tools rather than a blank fence.

### Rationale and constraints

- Reading: a `mermaid` fence and a `{mermaid}` directive both produce the diagram, with its source in a collapsed "Diagram source" disclosure shown only when the diagram fails to render. The picture is drawn at its natural size, never enlarged, and scaled down to the content width.
- The renderer is loaded only when the document holds a Mermaid diagram, from the extension bundle and under the page's Content Security Policy.
- The picture is inert: scripts and links inside the diagram do nothing. Page tools leave diagrams alone, and a diagram being edited in the preview is hidden until the editor closes.
- Theme: the colours come from the preview theme variables and the diagrams are drawn again when the theme mode changes; when a variable is missing a built-in fallback keeps the diagram readable.
- Typing: unchanged diagrams stay drawn after a content patch and only new or changed ones are drawn.
- Failure: one message says the diagram could not be drawn and a collapsed section holds the parser's reason as plain text, never HTML; the source stays available.
- Insert: the "Mermaid" button and the "/Mermaid" slash entry insert a starter flowchart fence, in the GFM palette mode only.
- Message strings, limits and known issues are in the SwRS of each behaviour.

### Use case diagram

```mermaid
sequenceDiagram
    actor W as Writer
    participant E as Editor
    participant P as Preview page
    participant M as Mermaid renderer
    W->>E: picks Mermaid in the palette or the slash menu
    E-->>W: starter flowchart fence
    W->>P: previews the document
    P->>M: draw the fence in the theme colours
    alt valid syntax
        M-->>P: picture sized to the content width
        P-->>W: picture
    else invalid syntax
        M-->>P: parser reason
        P-->>W: message with the reason on demand, source kept
    end
    W->>P: changes the theme
    P->>M: draw again in the new colours
```

### Main paths

#### Path S1: Insert a diagram and read it

1. Edit mode is on with the GFM palette
   - SwRS-MDOKFSTUDIO-DIAG-005: the writer picks Mermaid and a starter flowchart fence is inserted with Start selected
   - Option SwRS-MDOKFSTUDIO-DIAG-005 (refusal): the Strict or MyST palette offers no Mermaid
2. A Mermaid fence is in the document
   - SwRS-MDOKFSTUDIO-DIAG-001: the preview renders the fence as one picture with its source in a collapsed "Diagram source" disclosure shown only when the diagram fails to render
   - Option SwRS-MDOKFSTUDIO-DIAG-001 (boundary): an empty fence is left blank, with no message
3. The diagram is drawn as a picture
   - SwRS-MDOKFSTUDIO-DIAG-002: the reader changes the theme
   - Option SwRS-MDOKFSTUDIO-DIAG-002 (boundary): the colours stay the same, nothing is redrawn
   - Option SwRS-MDOKFSTUDIO-DIAG-003 (nominal): a content update that replaces the node keeps the earlier picture
4. The diagram is redrawn in the new theme, labels kept

#### Path S2: Break a diagram

1. A Mermaid fence holds invalid syntax
   - SwRS-MDOKFSTUDIO-DIAG-004: the page cannot draw it and shows one message with a collapsed "Show the parser error" section
   - Option SwRS-MDOKFSTUDIO-DIAG-004 (boundary): a reason that holds markup is shown as text
2. A parser message shows and the source stays available

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-DIAG-001](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-001.md): Mermaid fences become inert diagram pictures
  - [SwRS-MDOKFSTUDIO-DIAG-002](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-002.md): Mermaid colours follow the preview theme
  - [SwRS-MDOKFSTUDIO-DIAG-003](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-003.md): Diagrams are drawn once per source and theme, late results dropped
  - [SwRS-MDOKFSTUDIO-DIAG-004](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-004.md): Invalid Mermaid shows one message with the parser reason
  - [SwRS-MDOKFSTUDIO-DIAG-005](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-005.md): The Mermaid action inserts a starter flowchart in GFM mode
  - [SwRS-MDOKFSTUDIO-DIAG-028](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-028.md): A diagram engine script loads only when the page holds its figure
  - [SwRS-MDOKFSTUDIO-DIAG-043](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-043.md): A standalone page draws each diagram kind from its own inlined engine
  - [SwRS-MDOKFSTUDIO-DIAG-045](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-045.md): Mermaid diagrams are shown compact unless the author sets a size
  - [SwRS-MDOKFSTUDIO-DIAG-046](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-046.md): A Mermaid diagram under edit is hidden until its editor closes
<!-- okf:links:end -->
