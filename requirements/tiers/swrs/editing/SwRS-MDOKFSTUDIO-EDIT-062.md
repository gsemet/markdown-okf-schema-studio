---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-062
uuid: f3981b50-b5fa-45a4-aa2b-ee0addfbb744
title: An inline construct cut by an edge is balanced with its delimiters
description: When the edge-balancing setting is on and a selection starts or
  ends inside an inline construct it does not entirely contain, Markdown OKF
  Studio SHALL add that construct's missing delimiter, read from the source, to
  the raw copy.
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
  title: Both edges inside one construct
- id: S3
  title: Boundary crossed at the start
- id: S4
  title: Boundary crossed at the end
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/mapping/rawCopyInline.ts
tested_in_files:
- test/core/mapping/rawCopyBalanceContainers.test.ts
- test/core/mapping/rawCopyBalanceInline.test.ts
- test/visual/capture_raw_copy_balanced.py
- test/visual/rawCopyScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## An inline construct cut by an edge is balanced with its delimiters

### Normative behavior

When the edge-balancing setting is on and a selection starts or ends inside an inline construct it
does not entirely contain, Markdown OKF Studio SHALL add that construct's missing delimiter, read
from the source, to the raw copy.

### Scenario S1 (boundary): Setting off

- GIVEN the setting is off and `Hello **world** again`
- WHEN the reader selects from the `r` of `world` to the end of the line
- THEN the copy is `rld** again`

### Scenario S2 (boundary): Both edges inside one construct

- GIVEN the setting is on and both edges lie inside the bold `world`
- WHEN the reader copies
- THEN the clipboard holds the text between the edges, `orl`, with no delimiter

### Scenario S3 (nominal): Boundary crossed at the start

- GIVEN the setting is on
- WHEN the selection starts inside the bold `world` and ends after it
- THEN the opening `**` is added, read from the source

### Scenario S4 (nominal): Boundary crossed at the end

- GIVEN the setting is on
- WHEN the selection starts before the bold `world` and ends inside it
- THEN the closing `**` is added, read from the source

### Verification notes

- Method: unit tests of the core on rendered pages in test/core/mapping/rawCopyBalanceInline.test.ts and rawCopyBalanceContainers.test.ts; visual capture test/visual/capture_raw_copy_balanced.py.
- Detail: the setting is markdownOkfSchemaStudio.preview.rawCopy.balanceEdges (SwRS-MDOKFSTUDIO-EDIT-061).
- Criteria: each missing delimiter is added, and none when both edges lie inside the construct

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-010](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-010.md): A reader copies a selection as the exact Markdown under it
<!-- okf:links:end -->
