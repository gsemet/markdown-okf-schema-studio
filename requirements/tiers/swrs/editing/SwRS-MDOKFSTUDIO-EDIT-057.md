---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-057
uuid: 8d92272a-2b23-40bd-9cc0-20a1894a4047
title: A copied selection gives generated and included content as source
description: When a reader copies a selection that touches generated content or
  an included block, Markdown OKF Studio SHALL put on the clipboard the whole
  source construct that produces it, from its first character to its last.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-010
scenarios:
- id: S1
  title: An edge in generated content copies the whole construct
- id: S2
  title: A generated block that maps only its first line
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/mapping/rawCopy.ts
tested_in_files:
- test/core/mapping/rawCopy.test.ts
- test/visual/capture_raw_copy.py
default_owner_email: gaetan@xeberon.net
---

## A copied selection gives generated and included content as source

### Normative behavior

When a reader copies a selection that touches generated content or an included block, Markdown OKF
Studio SHALL put on the clipboard the whole source construct that produces it, from its first
character to its last.

### Scenario S1 (nominal): An edge in generated content copies the whole construct

- GIVEN an edge in a diagram, table of contents, image, math or included block, or in frontmatter
- WHEN the copy is taken
- THEN the whole construct is copied from its first to its last source line

### Scenario S2 (boundary): A generated block that maps only its first line

- GIVEN a generated block whose mapping holds only its first line
- WHEN the copy is taken
- THEN the closing fence of the source ends the construct

### Verification notes

- Method: unit tests of the core in test/core/mapping/rawCopy.test.ts (a generated or included block is copied whole whichever part the selection touches; the directive of every shipped diagram kind; an image, an inline formula and a role inside a paragraph; an abbreviation role with its title; the properties table as the whole frontmatter block); visual capture test/visual/capture_raw_copy.py.
- Detail: the generated content covers a diagram, a table of contents, the properties table, display or inline math, an image, a figure, a computed role and a block of an included file.
- Criteria: the construct is whole at the edge

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-010](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-010.md): A reader copies a selection as the exact Markdown under it
<!-- okf:links:end -->
