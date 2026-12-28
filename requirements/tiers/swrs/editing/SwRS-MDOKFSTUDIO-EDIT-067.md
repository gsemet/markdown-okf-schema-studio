---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-067
uuid: be7f72c0-438e-456c-958f-ede4b2c3ac73
title: A heading cut by an edge keeps its marker or its underline
description: When the edge-balancing setting is on and a selection starts inside
  an ATX heading or ends inside a setext heading, Markdown OKF Studio SHALL
  begin the raw copy with the heading marker or end it with the underline line,
  and copy the text between the edges alone when both edges lie in one heading.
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
  title: Both edges in one heading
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
- test/core/mapping/rawCopyBalanceContainers.test.ts
- test/visual/capture_raw_copy_balanced.py
default_owner_email: gaetan@xeberon.net
---

## A heading cut by an edge keeps its marker or its underline

### Normative behavior

When the edge-balancing setting is on and a selection starts inside an ATX heading or ends inside a
setext heading, Markdown OKF Studio SHALL begin the raw copy with the heading marker or end it with
the underline line, and copy the text between the edges alone when both edges lie in one heading.

### Scenario S1 (boundary): Setting off

- GIVEN the setting is off and `## Hello`
- WHEN the selection starts inside `Hello` and ends after the heading
- THEN the copy has no `##`

### Scenario S2 (boundary): Both edges in one heading

- GIVEN the setting is on and `## Hello world`
- WHEN the reader copies the `llo` of `Hello`, both edges before the end of the heading
- THEN the clipboard holds `llo`

### Scenario S3 (nominal): Boundary crossed at the start

- GIVEN the setting is on
- WHEN the selection starts inside an ATX heading and ends after it
- THEN `## ` is put before the text

### Scenario S4 (nominal): Boundary crossed at the end

- GIVEN the setting is on
- WHEN the selection starts before a setext heading and ends inside it
- THEN the underline line follows the text

### Verification notes

- Method: unit tests of the core on rendered pages in test/core/mapping/rawCopyBalanceBlocks.test.ts and rawCopyBalanceContainers.test.ts; visual capture test/visual/capture_raw_copy_balanced.py.
- Detail: the setting is markdownOkfSchemaStudio.preview.rawCopy.balanceEdges (SwRS-MDOKFSTUDIO-EDIT-061).
- Criteria: the marker or the underline is added when the heading is cut

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-010](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-010.md): A reader copies a selection as the exact Markdown under it
<!-- okf:links:end -->
