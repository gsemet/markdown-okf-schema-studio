---
type: StRS
id: StRS-MDOKFSTUDIO-PREVIEW-002
uuid: dcc2b09c-7859-4a0c-adc1-2d60efe92d71
title: A writer composes a document from included files
description: When a document includes other Markdown files, the Studio SHALL
  show the included content in place, keep a block that comes from an included
  file out of the copy, cut and paste edits of the including document, and
  report an include it cannot read.
project: markdown-okf-schema-studio
scope: preview
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Show an included file in place
user_need: Writers need to build a document from several files and still edit
  each file in its own place.
derived_by:
- SwRS-MDOKFSTUDIO-PREVIEW-005
- SwRS-MDOKFSTUDIO-PREVIEW-006
default_owner_email: gaetan@xeberon.net
---

## A writer composes a document from included files

### Normative behavior

When a document includes other Markdown files, the Studio SHALL show the included content in place, keep a block that comes from an included file out of the copy, cut and paste edits of the including document, and report an include it cannot read.

### Preserved stakeholder intent

Writers need to build a document from several files and still edit each file in its own place.

### Rationale and constraints

- Included content is shown in the including document but is edited in its own file: the editor never targets host lines for a block that comes from an include, so that block cannot be copied, cut or pasted next to (the refusal says so). A writer who wants to change it opens the included file.
- An include is read only from the folders the allowed-roots rule grants (see the use case about content the preview cannot render); depth, cycles, count and size are bounded, and a refused or missing include stays a placeholder with a warning.

### Use case diagram

```mermaid
sequenceDiagram
    actor W as Writer
    participant H as Extension host
    participant F as Included file
    participant P as Preview page
    W->>H: writes an include directive in the document
    H->>F: read the included Markdown file
    alt supported form, inside the allowed root, no cycle
        F-->>H: Markdown text
        H->>P: included blocks in place of the directive
    else refused or unsupported
        H->>P: a placeholder in place of the directive
    end
    P-->>W: shows the included content in place
    W->>F: edits the content in its own file
```

### Main paths

#### Path S1: Show an included file in place

1. A trusted document holds an include directive
   - SwRS-MDOKFSTUDIO-PREVIEW-005: the preview renders the included Markdown file in place of the directive and maps every included block to the lines of the directive
   - Option SwRS-MDOKFSTUDIO-PREVIEW-005 (refusal): an unsupported include form stays an unresolved placeholder
   - Option SwRS-MDOKFSTUDIO-PREVIEW-006 (refusal): an include outside the allowed root, or a cycle, is refused
2. The included content is shown in place

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-PREVIEW-005](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-005.md): An include is expanded in place and mapped to its directive
  - [SwRS-MDOKFSTUDIO-PREVIEW-006](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-006.md): Includes are bounded by depth, budget, size and allowed roots
<!-- okf:links:end -->
