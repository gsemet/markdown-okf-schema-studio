---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-063
uuid: 5a3fee6f-5225-4752-a73c-df265f1e404d
title: A container cut by an edge is balanced with its framing lines
description: When the edge-balancing setting is on and a selection starts or
  ends inside a fenced container, alert, quote or tab item it does not entirely
  contain, Markdown OKF Studio SHALL add that container's opening lines or
  closing line to the raw copy.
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
  title: Both edges inside one container
- id: S3
  title: Boundary crossed at the start
- id: S4
  title: Boundary crossed at the end
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/mapping/rawCopyBalance.ts
- src/core/mapping/rawCopyScan.ts
tested_in_files:
- test/core/mapping/rawCopyBalanceBlocks.test.ts
- test/core/mapping/rawCopyBalanceContainers.test.ts
- test/core/mapping/rawCopyBalanceNesting.test.ts
- test/visual/capture_raw_copy_balanced.py
- test/visual/rawCopyScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## A container cut by an edge is balanced with its framing lines

### Normative behavior

When the edge-balancing setting is on and a selection starts or ends inside a fenced container,
alert, quote or tab item it does not entirely contain, Markdown OKF Studio SHALL add that
container's opening lines or closing line to the raw copy.

### Scenario S1 (boundary): Setting off

- GIVEN the setting is off and a note admonition holding two paragraphs
- WHEN the selection starts inside the admonition and ends after it
- THEN the copy is the source verbatim, with no opening line

### Scenario S2 (boundary): Both edges inside one container

- GIVEN the setting is on and both edges lie inside the same admonition, quote or alert
- WHEN the reader copies
- THEN the clipboard holds its content with the container's line prefix removed and no fence line added

### Scenario S3 (nominal): Boundary crossed at the start

- GIVEN the setting is on
- WHEN the selection starts inside a container and ends after it
- THEN the container's opening lines are added before the text

### Scenario S4 (nominal): Boundary crossed at the end

- GIVEN the setting is on
- WHEN the selection starts before a container and ends inside it
- THEN the container's closing line is added after the text

### Verification notes

- Method: unit tests of the core on rendered pages, nested and listed containers included: test/core/mapping/rawCopyBalanceBlocks.test.ts, rawCopyBalanceContainers.test.ts and rawCopyBalanceNesting.test.ts; visual capture test/visual/capture_raw_copy_balanced.py.
- Detail: the setting is markdownOkfSchemaStudio.preview.rawCopy.balanceEdges (SwRS-MDOKFSTUDIO-EDIT-061).
- Criteria: the opening and closing lines of every cut container are added, and nothing when both edges lie inside

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-010](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-010.md): A reader copies a selection as the exact Markdown under it
<!-- okf:links:end -->
