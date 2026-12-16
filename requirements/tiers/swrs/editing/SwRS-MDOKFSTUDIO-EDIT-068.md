---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-068
uuid: 87145257-165e-4250-8f0f-c027956184e4
title: A definition, an HTML block or a footnote cut by an edge is balanced
description: 'When the edge-balancing setting is on and a selection starts or ends
  inside a definition, a raw HTML block or a footnote definition it does not entirely
  contain, Markdown OKF Studio SHALL add to the raw copy the lines that frame it:
  the term line and marker, the opening or closing tag, or the footnote label.'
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
  title: Both edges inside one element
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
default_owner_email: gaetan@xeberon.net
---

## A definition, an HTML block or a footnote cut by an edge is balanced

### Normative behavior

When the edge-balancing setting is on and a selection starts or ends inside a definition, a raw HTML
block or a footnote definition it does not entirely contain, Markdown OKF Studio SHALL add to the
raw copy the lines that frame it: the term line and marker, the opening or closing tag, or the
footnote label.

### Scenario S1 (boundary): Setting off

- GIVEN the setting is off and a definition list
- WHEN the selection starts inside a definition
- THEN the copy is the source verbatim

### Scenario S2 (boundary): Both edges inside one element

- GIVEN the setting is on and both edges lie inside one definition, HTML block or footnote
- WHEN the reader copies
- THEN the clipboard holds the text between the edges

### Scenario S3 (nominal): Boundary crossed at the start

- GIVEN the setting is on
- WHEN the selection starts inside a definition, an HTML block or a footnote definition and ends after it
- THEN the term line and marker, the opening tag line or the footnote label are added

### Scenario S4 (nominal): Boundary crossed at the end

- GIVEN the setting is on
- WHEN the selection starts before an HTML block and ends inside it
- THEN the matching closing tag is added

### Verification notes

- Method: unit tests of the core on rendered pages and on placed edges in test/core/mapping/rawCopyBalanceBlocks.test.ts.
- Detail: the setting is markdownOkfSchemaStudio.preview.rawCopy.balanceEdges (SwRS-MDOKFSTUDIO-EDIT-061).
- Criteria: the added lines match the source

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-010](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-010.md): A reader copies a selection as the exact Markdown under it
<!-- okf:links:end -->
