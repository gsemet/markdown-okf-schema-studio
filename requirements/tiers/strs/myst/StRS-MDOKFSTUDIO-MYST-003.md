---
type: StRS
id: StRS-MDOKFSTUDIO-MYST-003
uuid: 57486d1a-28f4-417c-8399-d0375937e762
title: A writer reads typeset maths offline and keeps bad formulas readable
description: When a document contains inline, display or aligned maths, Markdown
  OKF Studio SHALL show it typeset without network access and keep an invalid
  formula readable.
project: markdown-okf-schema-studio
scope: myst
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: A formula
user_need: A writer needs formulas rendered offline and failures left legible so
  that the writer can fix them in place.
derived_by:
- SwRS-MDOKFSTUDIO-MYST-008
- SwRS-MDOKFSTUDIO-MYST-025
- SwRS-MDOKFSTUDIO-MYST-026
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/myst.test.ts
accepted_in_files:
- test/integration/acceptance/myst.acceptance.ts
---

## A writer reads typeset maths offline and keeps bad formulas readable

### Normative behavior

When a document contains inline, display or aligned maths, Markdown OKF Studio SHALL show it typeset without network access and keep an invalid formula readable.

### Preserved stakeholder intent

Writers need formulas rendered offline and failures left legible so that they can fix them in place.

### Rationale and constraints

- Works with no network; an invalid formula is shown as its source text, not dropped.

### Use case diagram

```mermaid
sequenceDiagram
    actor W as Writer
    participant P as Preview page
    W->>P: writes inline, display or aligned maths, with no network
    alt a formula KaTeX can parse
        P-->>W: the formula typeset with the bundled KaTeX
    else an invalid formula
        P-->>W: the formula source, readable and marked as an error
    end
```

### Main paths

#### Path S1: A formula

1. A document holds `$...$`, `$$...$$` or a `{math}` role or directive
   - SwRS-MDOKFSTUDIO-MYST-008: the page typesets it with the KaTeX of the extension bundle, offline
   - Option SwRS-MDOKFSTUDIO-MYST-008 (refusal): an unparsable formula stays readable
2. The formula is typeset

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-MYST-008](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-008.md): Maths is typeset offline and bad formulas stay readable
  - [SwRS-MDOKFSTUDIO-MYST-025](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-025.md): Dollar prices stay text and keep their emphasis
  - [SwRS-MDOKFSTUDIO-MYST-026](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-026.md): A standalone page typesets maths with fonts held in the page
<!-- okf:links:end -->
