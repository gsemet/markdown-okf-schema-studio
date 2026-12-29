---
type: StRS
id: StRS-MDOKFSTUDIO-MYST-006
uuid: 2bca15d5-215d-4915-91e2-f067ec97a862
title: A writer sees a toctree list its documents and mark missing ones
description: When a document contains a table of contents directive, Markdown
  OKF Studio SHALL list the documents it names as links and mark missing ones.
project: markdown-okf-schema-studio
scope: myst
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: A table of contents
user_need: A writer needs to see the document tree that was declared so that
  missing pages are caught.
derived_by:
- SwRS-MDOKFSTUDIO-MYST-014
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/myst.test.ts
accepted_in_files:
- test/integration/acceptance/myst.acceptance.ts
---

## A writer sees a toctree list its documents and mark missing ones

### Normative behavior

When a document contains a table of contents directive, Markdown OKF Studio SHALL list the documents it names as links and mark missing ones.

### Preserved stakeholder intent

Writers need to see the document tree they declared so that they can catch missing pages.

### Rationale and constraints

- Documents that do not exist are marked, not silently dropped.

### Use case diagram

```mermaid
sequenceDiagram
    actor W as Writer
    participant P as Preview page
    W->>P: writes a table of contents directive
    loop each document it names
        alt the document exists
            P-->>W: a link labelled by its title, first heading or file name
        else the document is missing
            P-->>W: warned text without a link
        end
    end
```

### Main paths

#### Path S1: A table of contents

1. A document holds a `{toctree}`
   - SwRS-MDOKFSTUDIO-MYST-014: the page lists its documents as links that open in the preview, labelled by title, first heading or file name
   - Option SwRS-MDOKFSTUDIO-MYST-014 (refusal): a document that cannot be found shows as warned text without a link
2. The linked documents are listed

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-MYST-014](../../swrs/myst/SwRS-MDOKFSTUDIO-MYST-014.md): A toctree lists its documents as labelled preview links
<!-- okf:links:end -->
