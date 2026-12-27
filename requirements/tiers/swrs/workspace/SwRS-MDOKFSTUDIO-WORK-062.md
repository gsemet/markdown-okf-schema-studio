---
type: SwRS
id: SwRS-MDOKFSTUDIO-WORK-062
uuid: 88aa73d2-305e-42fb-8749-36648b2dd880
title: Markdown OKF Studio switches to edit mode when E is pressed
description: While the page is in preview mode, Markdown OKF Studio SHALL switch
  to edit mode when E is pressed alone outside any text field.
project: markdown-okf-schema-studio
scope: workspace
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-002
annotation_exemption: false
exemption_reason:
relates_to:
- SwRS-MDOKFSTUDIO-WORK-029
scenarios:
- id: S1
  title: E switches to edit mode
- id: S2
  title: E with a modifier or in a text field
derived_by: []
implemented_in_files:
- src/page/features/editMode.ts
tested_in_files:
- test/integration/realInput/editorWidgets.ts
- test/page/runtimeOpenInPreview.test.ts
default_owner_email: gaetan@xeberon.net
---

## Markdown OKF Studio switches to edit mode when E is pressed

### Normative behavior

While the page is in preview mode, Markdown OKF Studio SHALL switch to edit mode when E is pressed alone outside any text field.

### Scenario S1 (nominal): E switches to edit mode

- GIVEN a page in preview mode with a working Edit button
- WHEN E is pressed alone, with focus outside any text field
- THEN the page switches to edit mode as the Edit button does

### Scenario S2 (boundary): E with a modifier or in a text field

- GIVEN a page in preview mode
- WHEN E is pressed with Ctrl, Cmd, Alt or Shift, or inside an input, a text area, a select or an editable element
- THEN the mode stays unchanged and the key is not intercepted

### Verification notes

- Method: page tests (`test/page/runtimeOpenInPreview.test.ts`).
- Criteria: the E key sets edit mode only when pressed alone outside a text field.

### Related requirements

- SwRS-MDOKFSTUDIO-WORK-029: a document opens in preview mode

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-002](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-002.md): A writer switches edit mode and keeps it through a reload
- Relates to:
  - [SwRS-MDOKFSTUDIO-WORK-029](SwRS-MDOKFSTUDIO-WORK-029.md): A document opens in preview mode unless it was left in edit mode
<!-- okf:links:end -->
