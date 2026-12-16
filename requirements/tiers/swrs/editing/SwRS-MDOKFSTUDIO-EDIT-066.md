---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-066
uuid: 99a06d4d-0e37-4b43-8114-ec47b0c11401
title: A list item cut by an edge keeps its marker and shifted indent
description: When the edge-balancing setting is on and a selection starts inside
  a list item it does not entirely contain, Markdown OKF Studio SHALL begin the
  raw copy with that item's marker and shift the copied lines of the list left
  by the indentation of the shallowest copied item.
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
  title: Both edges inside one item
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
- test/core/mapping/rawCopyBalanceLists.test.ts
- test/core/mapping/rawCopyBalanceNesting.test.ts
- test/visual/capture_raw_copy_balanced.py
default_owner_email: gaetan@xeberon.net
---

## A list item cut by an edge keeps its marker and shifted indent

### Normative behavior

When the edge-balancing setting is on and a selection starts inside a list item it does not entirely
contain, Markdown OKF Studio SHALL begin the raw copy with that item's marker and shift the copied
lines of the list left by the indentation of the shallowest copied item.

### Scenario S1 (boundary): Setting off

- GIVEN the setting is off and a nested list
- WHEN the selection starts in a nested item
- THEN the copy is the source verbatim

### Scenario S2 (boundary): Both edges inside one item

- GIVEN the setting is on and both edges lie inside one list item
- WHEN the reader copies
- THEN the clipboard holds its content without the marker or the indentation

### Scenario S3 (nominal): Boundary crossed at the start

- GIVEN the setting is on and the selection starts inside a list item and ends after it
- WHEN the reader copies
- THEN the copy begins with the item's marker, the lines are shifted left by the shallowest copied item and the first marker is at most at column 3

### Scenario S4 (nominal): Boundary crossed at the end

- GIVEN the setting is on and the selection starts before a list and ends inside an item
- WHEN the reader copies
- THEN the copy keeps the source lines of the items it reaches, with no shift

### Verification notes

- Method: unit tests of the core on rendered pages in test/core/mapping/rawCopyBalanceLists.test.ts and rawCopyBalanceNesting.test.ts: nested, ordered, task and quoted lists, the 3-column cap; visual capture test/visual/capture_raw_copy_balanced.py.
- Detail: the setting is markdownOkfSchemaStudio.preview.rawCopy.balanceEdges (SwRS-MDOKFSTUDIO-EDIT-061).
- Criteria: the marker and the shift are as stated

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-010](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-010.md): A reader copies a selection as the exact Markdown under it
<!-- okf:links:end -->
