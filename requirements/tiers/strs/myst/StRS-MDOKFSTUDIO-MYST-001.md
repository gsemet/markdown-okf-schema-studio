---
type: StRS
id: StRS-MDOKFSTUDIO-MYST-001
uuid: 58ae7476-4265-5479-81c3-6b61c2b7994c
title: A reader reads a MyST code directive with its file name and caption
description: When a document holds a MyST code directive, Markdown OKF Studio
  SHALL show its code literally with the start line, emphasized lines, file name
  and caption that the directive sets.
project: markdown-okf-schema-studio
scope: myst
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Read a captioned listing
user_need: A writer needs a code directive to point readers at specific lines
  and name its source, so that a listing reads in the preview as it does in
  published documentation.
derived_by:
- SwRS-MDOKFSTUDIO-MYST-001
- SwRS-MDOKFSTUDIO-MYST-002
default_owner_email: gaetan@xeberon.net
supersedes: []
tested_in_files:
- test/walks/myst.test.ts
accepted_in_files:
- test/integration/acceptance/myst.acceptance.ts
---

## A reader reads a MyST code directive with its file name and caption

### Normative behavior

When a document holds a MyST code directive, Markdown OKF Studio SHALL show its code literally with the start line, emphasized lines, file name and caption that the directive sets.

### Preserved stakeholder intent

Authors need listings that point readers at specific lines and name their source, with the options of the MyST code directive honoured in the preview.

### Rationale and constraints

- A MyST code directive sets its start line, emphasized lines, file name and caption.
- Invalid option values fall back to the plain listing.

### Use case diagram

```mermaid
sequenceDiagram
    actor R as Reader
    participant P as Preview page
    R->>P: opens a document with a MyST code directive
    P-->>R: the code with its start line and emphasized lines
    opt a file name or a caption option
        P-->>R: the file name or caption above the code
    end
```

### Main paths

#### Path S1: Read a captioned listing

1. A document holds a MyST code directive with a file name, a caption, a start line and emphasized lines
   - SwRS-MDOKFSTUDIO-MYST-001: the page shows the file name above the code and the caption as a title bar joined to the block
   - Option SwRS-MDOKFSTUDIO-MYST-001 (refusal): without a file name option, no file name line is shown
2. The listing shows its file name and its caption
   - SwRS-MDOKFSTUDIO-MYST-002: the page numbers the lines from the start value and emphasizes the listed lines
   - Option SwRS-MDOKFSTUDIO-MYST-002 (refusal): an invalid option value falls back
3. The code is shown literally, numbered and emphasized

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-MYST-001](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-001.md): A code directive shows its file name or caption above the code
  - [SwRS-MDOKFSTUDIO-MYST-002](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-002.md): Code directive lines are numbered and emphasized
<!-- okf:links:end -->
