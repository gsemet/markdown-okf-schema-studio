---
type: StRS
id: StRS-MDOKFSTUDIO-MYST-006
uuid: 57486d1a-28f4-417c-8399-d0375937e762
title: Maths is typeset offline and bad formulas stay readable
description: When a document contains inline, display or aligned maths, the
  Studio SHALL show it typeset without network access, and keep an invalid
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
user_need: As a writer, I want formulas rendered offline and failures left
  legible so that I can fix them in place.
derived_by:
- SwRS-MDOKFSTUDIO-MYST-024
- SwRS-MDOKFSTUDIO-MYST-025
- SwRS-MDOKFSTUDIO-MYST-026
- SwRS-MDOKFSTUDIO-MYST-027
- SwRS-MDOKFSTUDIO-MYST-028
- SwRS-MDOKFSTUDIO-MYST-029
- SwRS-MDOKFSTUDIO-MYST-102
- SwRS-MDOKFSTUDIO-MYST-103
default_owner_email: gaetan@xeberon.net
---

## Maths is typeset offline and bad formulas stay readable

### Normative behavior

When a document contains inline, display or aligned maths, the Studio SHALL show it typeset without network access, and keep an invalid formula readable.

### Preserved stakeholder intent

As a writer, I want formulas rendered offline and failures left legible so that I can fix them in place.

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
   - SwRS-MDOKFSTUDIO-MYST-024: the page typesets it with the KaTeX of the extension bundle, offline
   - Option SwRS-MDOKFSTUDIO-MYST-024 (refusal): an unparsable formula stays readable
2. The formula is typeset

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-MYST-024](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-024.md): Maths is typeset offline by KaTeX and bad formulas stay readable
  - [SwRS-MDOKFSTUDIO-MYST-025](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-025.md): Maths typesets offline without inline styles
  - [SwRS-MDOKFSTUDIO-MYST-026](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-026.md): Unparsable formulas stay readable
  - [SwRS-MDOKFSTUDIO-MYST-027](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-027.md): Maths cannot run active content
  - [SwRS-MDOKFSTUDIO-MYST-028](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-028.md): Sphinx-style math delimiters are typeset
  - [SwRS-MDOKFSTUDIO-MYST-029](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-029.md): Long display equations scroll inside their box
  - [SwRS-MDOKFSTUDIO-MYST-102](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-102.md): Dollar prices stay text and keep their emphasis
  - [SwRS-MDOKFSTUDIO-MYST-103](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-103.md): A standalone page typesets maths with fonts held in the page
<!-- okf:links:end -->
