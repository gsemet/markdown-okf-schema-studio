---
type: StRS
id: StRS-MDOKFSTUDIO-MYST-002
uuid: 7a515e64-8640-46e7-a87b-013219481ae4
title: A writer sees constructs a build resolves as labelled placeholders
description: When a document uses a citation, a bibliography or an unknown
  directive, or holds a fence the parser cannot build, Markdown OKF Studio SHALL
  show an inert, labelled placeholder or the source as code, and render the rest
  of the document.
project: markdown-okf-schema-studio
scope: myst
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: A construct only a build resolves
- id: S2
  title: A fence the parser cannot build
user_need: A writer needs to know which constructs need a full project build so
  that the writer does not mistake a placeholder for a result.
derived_by:
- SwRS-MDOKFSTUDIO-MYST-020
- SwRS-MDOKFSTUDIO-MYST-029
- SwRS-MDOKFSTUDIO-MYST-030
- SwRS-MDOKFSTUDIO-PREVIEW-007
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/myst.test.ts
accepted_in_files:
- test/integration/acceptance/myst.acceptance.ts
---

## A writer sees constructs a build resolves as labelled placeholders

### Normative behavior

When a document uses a citation, a bibliography or an unknown directive, or holds a fence the parser cannot build, Markdown OKF Studio SHALL show an inert, labelled placeholder or the source as code, and render the rest of the document.

### Preserved stakeholder intent

Writers need to know which constructs need a full project build so that they do not mistake a placeholder for a result.

### Rationale and constraints

- Placeholders never pretend to be the built result.

### Use case diagram

```mermaid
sequenceDiagram
    actor W as Writer
    participant P as Preview page
    W->>P: writes a citation, a bibliography or an unknown directive
    P-->>W: an inert, muted placeholder with its name, arguments and body
    P-->>W: a warning for a directive, and the render stays successful
    W->>P: writes a directive or fence the parser cannot build
    P-->>W: its raw source lines as a code block, and the rest of the document
```

### Main paths

#### Path S1: A construct only a build resolves

1. A document holds a construct that only a full project build can resolve
   - SwRS-MDOKFSTUDIO-PREVIEW-007: the page renders an inert, muted placeholder with its name, arguments and body, and lists a warning for a directive
   - Option SwRS-MDOKFSTUDIO-PREVIEW-007 (boundary): a citation
2. A muted placeholder is drawn and the render stays successful

#### Path S2: A fence the parser cannot build

1. A document holds a directive or fence the parser cannot build
   - SwRS-MDOKFSTUDIO-MYST-020: the page renders its raw source lines as a code block and renders the rest of the document
   - Option SwRS-MDOKFSTUDIO-MYST-020 (refusal): labels and includes are not touched
   - SwRS-MDOKFSTUDIO-MYST-029: a fence left open before a heading shows only its opening line, with a warning
   - Option SwRS-MDOKFSTUDIO-MYST-030 (boundary): a +++ line inside a container renders as text
2. The raw source is shown as code and the rest of the document is drawn

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-MYST-020](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-020.md): A construct the parser cannot build shows as source code
  - [SwRS-MDOKFSTUDIO-MYST-029](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-029.md): An unclosed fence before a heading shows only its opening line
  - [SwRS-MDOKFSTUDIO-MYST-030](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-030.md): A +++ line inside a container renders as text
  - [SwRS-MDOKFSTUDIO-PREVIEW-007](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-007.md): Build-dependent constructs show an inert placeholder with a warning
<!-- okf:links:end -->
