---
type: SwRS
id: SwRS-MDOKFSTUDIO-WORK-029
uuid: 1936f6fb-193d-4705-95c6-c1885473a447
title: "A document opens in preview mode unless it was left in edit mode"
description: "When a document opens in a panel, Markdown OKF Studio SHALL start the
  page in preview mode, unless the saved state of that same document holds edit mode."
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-002
relates_to:
- SwRS-MDOKFSTUDIO-WORK-062
scenarios:
- id: S1
  title: Another document replaces the one shown in the panel
- id: S2
  title: A fresh panel
- id: S3
  title: The same document reloads
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/runtime.ts
tested_in_files:
- test/page/runtimeOpenInPreview.test.ts
default_owner_email: gaetan@xeberon.net
---

## A document opens in preview mode unless it was left in edit mode

### Normative behavior

When a document opens in a panel, Markdown OKF Studio SHALL start the page in preview mode, unless
the saved state of that same document holds edit mode.

### Scenario S1 (nominal): Another document replaces the one shown in the panel

- GIVEN a panel whose saved state names document A with edit mode on
- WHEN document B opens in the same panel
- THEN B starts in preview mode, whatever the stored workspace edit mode is

### Scenario S2 (nominal): A fresh panel

- GIVEN a panel with no saved state and a workspace whose stored edit mode is true
- WHEN a document opens
- THEN the page starts in preview mode

### Scenario S3 (boundary): The same document reloads

- GIVEN a panel whose saved state names the same document with edit mode on
- WHEN the page reloads
- THEN the page starts in edit mode (see SwRS-MDOKFSTUDIO-WORK-028)

### Verification notes

- Method: page tests (`test/page/runtimeOpenInPreview.test.ts`).
- Criteria: the page starts in preview mode after a saved state of another document and in a fresh panel; the E key sets edit mode only as described.
- Statement detail moved out: the switch to edit mode by the E key is the behaviour of its own SwRS (see SwRS-MDOKFSTUDIO-WORK-062).

### Related requirements

- SwRS-MDOKFSTUDIO-WORK-062: the E key switches the page to edit mode

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-002](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-002.md): A writer switches edit mode and keeps it through a reload
- Relates to:
  - [SwRS-MDOKFSTUDIO-WORK-062](SwRS-MDOKFSTUDIO-WORK-062.md): Markdown OKF Studio switches to edit mode when E is pressed
<!-- okf:links:end -->
