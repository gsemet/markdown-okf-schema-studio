---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-060
uuid: c6973fa9-320e-47f2-bc6a-e6c35c8a676c
title: A copy sets plain text to Markdown and HTML to the rendered selection
description: When a reader copies a selection, Markdown OKF Studio SHALL set the
  plain text of the clipboard to the raw Markdown of the selection and its HTML
  to the rendered selection without chrome, and cancel the browser's copy.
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
  title: Both formats are set
- id: S2
  title: A copy event without clipboard data
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/rawCopy.ts
tested_in_files:
- test/page/runtimeRawCopy.test.ts
- test/visual/rawCopyScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## A copy sets plain text to Markdown and HTML to the rendered selection

### Normative behavior

When a reader copies a selection, Markdown OKF Studio SHALL set the plain text of the clipboard to
the raw Markdown of the selection and its HTML to the rendered selection without chrome, and cancel
the browser's copy.

### Scenario S1 (nominal): Both formats are set

- GIVEN a taken copy
- WHEN the page sets the clipboard
- THEN text/plain holds the raw Markdown, text/html the rendered selection without chrome

### Scenario S2 (refusal): A copy event without clipboard data

- GIVEN the copy event carries no clipboard data
- WHEN the copy is taken
- THEN the page does nothing and the browser's copy runs

### Verification notes

- Method: unit tests of the page in test/page/runtimeRawCopy.test.ts (a copy with the source text of the shown render puts the Markdown on the clipboard and cancels the browser's copy); real VS Code input test; visual scenarios test/visual/rawCopyScenarios.ts.
- Detail: the two clipboard formats are text/plain and text/html.
- Criteria: both formats are set and the native copy is cancelled

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-010](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-010.md): A reader copies a selection as the exact Markdown under it
<!-- okf:links:end -->
