---
type: StRS
id: StRS-MDOKFSTUDIO-MDEXT-001
uuid: ed534e62-bb6d-5f49-803c-68140249684b
title: A reader reads the Studio's own Markdown additions safely
description: When a document uses a legacy bold alert marker in a block quote or
  a coloured span, Markdown OKF Studio SHALL render the marker as an admonition
  and keep only safe colours on the span.
project: markdown-okf-schema-studio
scope: markdown-extensions
req_lifecycle: approved
status: stable
approved_by: gaetan@xeberon.net
approved_at: '2026-12-28T05:21:43+01:00'
verified:
  by: human:gaetan@xeberon.net
  at: '2026-12-28T05:21:43+01:00'
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Legacy bold alert markers and coloured spans
user_need: A writer needs a bold word in a block quote to show as an admonition
  and a coloured word to show its colour, so that no unsafe colour ever reaches
  the preview.
derived_by:
- SwRS-MDOKFSTUDIO-MDEXT-001
- SwRS-MDOKFSTUDIO-MDEXT-004
default_owner_email: gaetan@xeberon.net
supersedes: []
tested_in_files:
- test/walks/markdown-extensions.test.ts
accepted_in_files:
- test/integration/acceptance/gfm.acceptance.ts
---

## A reader reads the Studio's own Markdown additions safely

### Normative behavior

When a document uses a legacy bold alert marker in a block quote or a coloured span, Markdown OKF Studio SHALL render the marker as an admonition and keep only safe colours on the span.

### Preserved stakeholder intent

Writers who mark a note with a bold word in a block quote expect an admonition in the preview. They also expect a coloured span to show its colour, and expect unsafe colours never to reach the preview.

### Rationale and constraints

- Applies to documents using LF or CRLF line endings; a legacy bold marker inside a code fence stays literal.
- Only named, hex, rgb/rgba and hsl/hsla colours are kept on coloured text.
- These constructs are Studio additions to the GFM specification, which is why they live in the markdown-extensions scope; GitHub alerts and footnotes belong to the gfm scope.

### Use case diagram

```mermaid
sequenceDiagram
    actor W as Writer
    participant P as Preview page
    W->>P: writes a legacy bold alert marker or a coloured span, in an LF or a CRLF file
    opt a block quote that starts with a bold Note, Important or Warning marker
        P-->>W: an admonition of that type
    end
    opt a coloured span
        P-->>W: the text with its colour, only if the colour is safe
    end
```

### Main paths

#### Path S1: Legacy bold alert markers and coloured spans

1. A document holds a block quote that starts with a bold Note, Important or Warning marker alone on its line, and a coloured span
   - SwRS-MDOKFSTUDIO-MDEXT-001: the page shows the block quote as an admonition of the marker's type, with the quoted lines as its body
   - Option SwRS-MDOKFSTUDIO-MDEXT-001 (refusal): a marker followed by more text on its line stays in a plain block quote
2. The block quote is shown as an admonition
   - SwRS-MDOKFSTUDIO-MDEXT-004: the page gives the span its safe colours and nothing else of its style
   - Option SwRS-MDOKFSTUDIO-MDEXT-004 (refusal): a span with no safe colour keeps its text, uncoloured
3. The coloured text is shown in its safe colours only

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-MDEXT-001](../../swrs/markdown-extensions/SwRS-MDOKFSTUDIO-MDEXT-001.md): Legacy bold markers render as admonitions
  - [SwRS-MDOKFSTUDIO-MDEXT-004](../../swrs/markdown-extensions/SwRS-MDOKFSTUDIO-MDEXT-004.md): Colour spans keep safe colours only
<!-- okf:links:end -->
