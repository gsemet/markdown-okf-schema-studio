---
type: StRS
id: StRS-MDOKFSTUDIO-DIAG-002
uuid: 9254b21e-ff7b-4d61-abe6-332c662824f6
title: "A writer reads PlantUML diagrams without any setup"
description: "When a writer previews a document with a PlantUML fence or directive,
  Markdown OKF Studio SHALL draw it with the bundled engine in the preview colours,
  without Java or network, and, when the engine cannot draw it, show a message naming
  the cause and the JAR option and keep the source readable."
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
depends_on:
- SwRS-MDOKFSTUDIO-DIAG-003
- SwRS-MDOKFSTUDIO-DIAG-028
scenarios:
- id: S1
  title: Read a PlantUML diagram
- id: S2
  title: Learn why a diagram has no picture
user_need: "A writer needs PlantUML pictures right after installing the extension,
  also in Restricted Mode, and a cause and a way forward when a diagram has no picture,
  so that no block stays blank without a reason."
derived_by:
- SwRS-MDOKFSTUDIO-DIAG-006
- SwRS-MDOKFSTUDIO-DIAG-007
- SwRS-MDOKFSTUDIO-DIAG-008
- SwRS-MDOKFSTUDIO-DIAG-009
- SwRS-MDOKFSTUDIO-DIAG-012
- SwRS-MDOKFSTUDIO-DIAG-043
default_owner_email: gaetan@xeberon.net
supersedes: []
tested_in_files:
- test/walks/diagrams.test.ts
accepted_in_files:
- test/integration/acceptance/diagrams.acceptance.ts
---

## A writer reads PlantUML diagrams without any setup

### Normative behavior

When a writer previews a document with a PlantUML fence or directive, Markdown OKF Studio SHALL draw it with the bundled engine in the preview colours, without Java or network, and, when the engine cannot draw it, show a message naming the cause and the JAR option and keep the source readable.

### Preserved stakeholder intent

Writers expect PlantUML to work from the first preview, without Java, Graphviz, a JAR, a process or network access. They expect unchanged diagrams not to be redrawn when they edit nearby text or flip the theme, and a failed or unsupported diagram to say why and how to proceed, never to disappear.

### Rationale and constraints

- Reading: `plantuml` fences and `{plantuml}` or `{uml}` directives produce a diagram, with the source in a collapsed "Diagram source" disclosure shown only when the diagram fails to render. The `@startuml` wrapper is the writer's.
- The default engine is bundled and runs in the preview page: it starts no process, reads no executable or JAR, sends nothing over the network, and works in Restricted Mode. Its script is loaded only when the page has a PlantUML diagram, under the unchanged Content Security Policy.
- Pictures follow the light or dark variant of the preview, are inert and stay inside the content width.
- The engine is pinned to an exact version of `@plantuml/core`, because earlier versions are GPL, and its licence is packaged with it.
- Typing: unchanged diagrams are kept and not drawn again; a result that was refused, or superseded by a newer render, is never shown in place of it.
- Failure: a refused directive (URL, library, `theme ... from`) shows one message naming the directive and its line, and a failed or oversized source shows its cause; both give the JAR option hint, no picture, and keep the source.
- Limits, exact messages and known issues are in the SwRS of each behaviour.

### Use case diagram

```mermaid
sequenceDiagram
    actor W as Writer
    participant P as Preview page
    participant G as Built-in PlantUML engine
    W->>P: previews a document with a PlantUML fence
    P->>G: draw it, with no Java and no network
    alt drawn
        G-->>P: picture in the light or dark variant
        P-->>W: picture
    else refused or failed
        G-->>P: cause
        P-->>W: message with the cause and the JAR option, source kept
    end
```

### Main paths

#### Path S1: Read a PlantUML diagram

1. The document holds a PlantUML diagram
   - SwRS-MDOKFSTUDIO-DIAG-006: the built-in engine draws the fence or directive as one inert centred picture
   - Option SwRS-MDOKFSTUDIO-DIAG-006 (boundary): the text is kept as written
   - Option SwRS-MDOKFSTUDIO-DIAG-009 (nominal): a content patch draws only the new diagrams
2. The diagram is drawn as a picture in the light or dark variant of the preview

#### Path S2: Learn why a diagram has no picture

1. The document holds a PlantUML diagram
   - SwRS-MDOKFSTUDIO-DIAG-008: the built-in engine fails or refuses a library, a URL or too long a source and shows one message that says why
   - Option SwRS-MDOKFSTUDIO-DIAG-008 (boundary): a source over 1 MiB
2. A message says why there is no picture

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-DIAG-006](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-006.md): PlantUML fences become centred inert pictures from the built-in engine
  - [SwRS-MDOKFSTUDIO-DIAG-007](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-007.md): The JAR setting chooses the PlantUML engine
  - [SwRS-MDOKFSTUDIO-DIAG-008](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-008.md): The built-in engine refuses a URL, a library or too large a source
  - [SwRS-MDOKFSTUDIO-DIAG-009](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-009.md): Built-in pictures are kept by source and drawn one at a time
  - [SwRS-MDOKFSTUDIO-DIAG-012](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-012.md): Served include files are watched and redraw their diagrams
  - [SwRS-MDOKFSTUDIO-DIAG-043](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-043.md): A standalone page draws each diagram kind from its own inlined engine
- Depends on:
  - [SwRS-MDOKFSTUDIO-DIAG-003](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-003.md): Diagrams are drawn once per source and theme, late results dropped
  - [SwRS-MDOKFSTUDIO-DIAG-028](../../swrs/diagrams/SwRS-MDOKFSTUDIO-DIAG-028.md): A diagram engine script loads only when the page holds its figure
<!-- okf:links:end -->
