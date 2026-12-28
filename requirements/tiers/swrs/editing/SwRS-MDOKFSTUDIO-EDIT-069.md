---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-069
uuid: 621e2671-3ddf-4971-a7a3-ffd5cc858f9b
title: An edge the alignment cannot place snaps to its whole element
description: When an edge of a copied selection cannot be placed in the source,
  Markdown OKF Studio SHALL move the start edge to the start and the end edge to
  the end of the innermost mapped element that holds it, with the edge-balancing
  setting off or on.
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
  title: Setting off, an edge not placed
- id: S2
  title: Setting on, the same edge
- id: S3
  title: Start after the end
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/mapping/rawCopyEdges.ts
tested_in_files:
- test/core/mapping/rawCopy.test.ts
- test/core/mapping/rawCopyBalanceNesting.test.ts
- test/page/runtimeRawCopy.test.ts
default_owner_email: gaetan@xeberon.net
---

## An edge the alignment cannot place snaps to its whole element

### Normative behavior

When an edge of a copied selection cannot be placed in the source, Markdown OKF Studio SHALL move
the start edge to the start and the end edge to the end of the innermost mapped element that holds
it, with the edge-balancing setting off or on.

### Scenario S1 (nominal): Setting off, an edge not placed

- GIVEN the setting is off and an edge that the alignment cannot place
- WHEN the reader copies
- THEN the start edge moves to the start and the end edge to the end of the innermost mapped element that holds it

### Scenario S2 (nominal): Setting on, the same edge

- GIVEN the setting is on
- WHEN the reader copies
- THEN the same snap, then the balancing of the snapped edges

### Scenario S3 (refusal): Start after the end

- GIVEN the start edge lies after the end edge
- WHEN the reader copies
- THEN the copy holds the shown text, not the Markdown (SwRS-MDOKFSTUDIO-EDIT-055)

### Verification notes

- Method: unit tests of the core in test/core/mapping/rawCopyBalanceNesting.test.ts (an unplaced edge snaps to its element, off and on; a reversed cut gives no Markdown); test/page/runtimeRawCopy.test.ts (S3: the page then holds the shown text).
- Detail: the setting is markdownOkfSchemaStudio.preview.rawCopy.balanceEdges (SwRS-MDOKFSTUDIO-EDIT-061).
- Criteria: no unplaced edge leaves the copy without its Markdown unless the start lies after the end

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-010](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-010.md): A reader copies a selection as the exact Markdown under it
<!-- okf:links:end -->
