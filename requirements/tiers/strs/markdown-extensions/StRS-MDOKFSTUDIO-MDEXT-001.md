---
type: StRS
id: StRS-MDOKFSTUDIO-MDEXT-001
uuid: ed534e62-bb6d-5f49-803c-68140249684b
title: GitHub extensions render as on GitHub, safely
description: When a document uses GitHub alerts, footnotes or the small raw HTML
  subset of collapsible details, keyboard keys, HTML tables and coloured spans,
  the Studio SHALL show them as GitHub would, in both LF and CRLF files, and
  drop unsafe colours.
project: markdown-okf-schema-studio
scope: markdown-extensions
req_lifecycle: approved
status: stable
approved_by: gaetan@xeberon.net
approved_at: '2026-12-16T12:00:00+01:00'
verified:
  by: human:gaetan@xeberon.net
  at: '2026-12-16T12:00:00+01:00'
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Alerts and raw HTML tables
user_need: A writer needs alerts, footnotes and the small raw HTML subset used
  in GitHub documents to display as they do on GitHub, so that a README reads
  the same in the preview and on GitHub.
derived_by:
- SwRS-MDOKFSTUDIO-MDEXT-001
- SwRS-MDOKFSTUDIO-MDEXT-004
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## GitHub extensions render as on GitHub, safely

### Normative behavior

When a document uses GitHub alerts, footnotes or the small raw HTML subset of collapsible details, keyboard keys, HTML tables and coloured spans, the Studio SHALL show them as GitHub would, in both LF and CRLF files, and drop unsafe colours.

### Preserved stakeholder intent

Writers expect alerts and footnotes to look in the preview as they do on GitHub, whatever the line endings of the file. They also expect the small raw HTML subset used in GitHub documents to display, and expect unsafe colours never to reach the preview.

### Rationale and constraints

- Applies to documents using LF or CRLF line endings; alerts inside code fences stay literal.
- Only named, hex, rgb/rgba and hsl/hsla colours are kept on coloured text.
- These constructs are GitHub extensions to the GFM specification, which is why they live in the markdown-extensions scope.

### Use case diagram

```mermaid
sequenceDiagram
    actor W as Writer
    participant P as Preview page
    W->>P: writes GitHub alerts, footnotes or raw HTML, in an LF or a CRLF file
    opt a block quote that starts with a GitHub alert marker
        P-->>W: an admonition of that type
    end
    opt a footnote reference
        P-->>W: the footnote, linked both ways
    end
    opt raw HTML details, keyboard keys, tables or coloured spans
        P-->>W: the allowed subset, with only safe colours
    end
```

### Main paths

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-MDEXT-001](../../swrs/markdown-extensions/SwRS-MDOKFSTUDIO-MDEXT-001.md): Legacy bold markers render as admonitions
  - [SwRS-MDOKFSTUDIO-MDEXT-004](../../swrs/markdown-extensions/SwRS-MDOKFSTUDIO-MDEXT-004.md): Colour spans keep safe colours only
<!-- okf:links:end -->
