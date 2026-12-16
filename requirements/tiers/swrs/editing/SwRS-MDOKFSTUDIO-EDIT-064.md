---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-064
uuid: d906d86a-5f9b-429f-ae88-bfd4a41dd1ec
title: A code block cut by an edge is balanced with its fences
description: When the edge-balancing setting is on and a selection starts or
  ends inside a code block and leaves it, Markdown OKF Studio SHALL add the
  opening or closing fence line of that code block to the raw copy.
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
  title: Setting off
- id: S2
  title: Both edges inside one code block
- id: S3
  title: Boundary crossed at the start
- id: S4
  title: Boundary crossed at the end
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/mapping/rawCopyBalance.ts
tested_in_files:
- test/core/mapping/rawCopyBalanceBlocks.test.ts
- test/visual/capture_raw_copy_balanced.py
default_owner_email: gaetan@xeberon.net
---

## A code block cut by an edge is balanced with its fences

### Normative behavior

When the edge-balancing setting is on and a selection starts or ends inside a code block and leaves
it, Markdown OKF Studio SHALL add the opening or closing fence line of that code block to the raw
copy.

### Scenario S1 (boundary): Setting off

- GIVEN the setting is off and a fenced code block
- WHEN the selection starts inside the code and ends after the block
- THEN the copy is the source verbatim

### Scenario S2 (boundary): Both edges inside one code block

- GIVEN the setting is on and the code block lies in a list item
- WHEN the reader copies from one code line to another
- THEN the clipboard holds the code text with the container indentation removed

### Scenario S3 (nominal): Boundary crossed at the start

- GIVEN the setting is on
- WHEN the selection starts inside the code block and ends after it
- THEN the opening fence line is added

### Scenario S4 (nominal): Boundary crossed at the end

- GIVEN the setting is on
- WHEN the selection starts before the code block and ends inside it
- THEN the closing fence line is added

### Verification notes

- Method: unit tests of the core on rendered pages in test/core/mapping/rawCopyBalanceBlocks.test.ts; visual capture test/visual/capture_raw_copy_balanced.py.
- Detail: the setting is markdownOkfSchemaStudio.preview.rawCopy.balanceEdges (SwRS-MDOKFSTUDIO-EDIT-061).
- Criteria: the code is copied alone when both edges lie inside, and fenced when it is cut

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-010](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-010.md): A reader copies a selection as the exact Markdown under it
<!-- okf:links:end -->
