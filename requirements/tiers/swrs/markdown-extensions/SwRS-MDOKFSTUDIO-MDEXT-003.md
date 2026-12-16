---
type: SwRS
id: SwRS-MDOKFSTUDIO-MDEXT-003
uuid: 2bf8047d-d69b-523f-930a-c2f381e6eee1
title: Clicking a checkbox in a table cell toggles one source character
description: When a writer clicks a checkbox in a table cell in edit mode,
  Markdown OKF Studio SHALL change only the character between its brackets in
  the source, without opening a block editor.
project: markdown-okf-schema-studio
scope: markdown-extensions
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-001
depends_on:
- SwRS-MDOKFSTUDIO-TRUST-011
- SwRS-MDOKFSTUDIO-TRUST-003
- SwRS-MDOKFSTUDIO-TRUST-013
- SwRS-MDOKFSTUDIO-TRUST-016
- SwRS-MDOKFSTUDIO-EDIT-009
- SwRS-MDOKFSTUDIO-EDIT-013
- SwRS-MDOKFSTUDIO-EDIT-001
relates_to:
- SwRS-MDOKFSTUDIO-EDIT-001
- SwRS-MDOKFSTUDIO-GFM-016
scenarios:
- id: S1
  title: Toggle in a table cell in edit mode
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/edits/sourceEdits.ts
- src/page/features/checkboxes.ts
- src/session/features/sourceEdits.ts
tested_in_files:
- test/host-vscode/documents.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## Clicking a checkbox in a table cell toggles one source character

### Normative behavior

When a writer clicks a checkbox in a table cell in edit mode, Markdown OKF Studio SHALL change only the character between its brackets in the source, without opening a block editor.

### Scenario S1 (nominal): Toggle in a table cell in edit mode

- GIVEN edit mode and '[ ]' in a table cell
- WHEN the checkbox is clicked
- THEN only that character changes and no block editor opens

### Verification notes

- Method: test/core/edits/sourceEdits.test.ts (toggle in a table cell: unit test of the one-character edit).
- Method: test/host-vscode/documents.test.ts (the test "an own undo step without a visible editor, and a plain edit, go through a workspace edit": the host applies the toggle, one undo step, through workspace.applyEdit).
- Shared rules: the refusals, the message validation and the revert of the box are those of SwRS-MDOKFSTUDIO-EDIT-001, verified there.
- Criteria: The edit replaces exactly one character, the one between the brackets of the checkbox of the cell, and opens no block editor.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-001](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-001.md): A writer toggles task checkboxes from the preview
- Depends on:
  - [SwRS-MDOKFSTUDIO-TRUST-011](../trust/SwRS-MDOKFSTUDIO-TRUST-011.md): Every page message has a registered type and a valid envelope before any handler runs
  - [SwRS-MDOKFSTUDIO-TRUST-003](../trust/SwRS-MDOKFSTUDIO-TRUST-003.md): The host handles the page messages of every preview, whatever the trust
  - [SwRS-MDOKFSTUDIO-TRUST-013](../trust/SwRS-MDOKFSTUDIO-TRUST-013.md): A page message is matched to the shown render or document by the gate of its type
  - [SwRS-MDOKFSTUDIO-TRUST-016](../trust/SwRS-MDOKFSTUDIO-TRUST-016.md): Every page request is answered once by its id and result type, or ends with a readable error
  - [SwRS-MDOKFSTUDIO-EDIT-009](../editing/SwRS-MDOKFSTUDIO-EDIT-009.md): One edit at a time: an open editor blocks other edits, opens and refreshes
  - [SwRS-MDOKFSTUDIO-EDIT-013](../editing/SwRS-MDOKFSTUDIO-EDIT-013.md): Every host source edit is one undo step, renders once and reports a failed apply
  - [SwRS-MDOKFSTUDIO-EDIT-001](../editing/SwRS-MDOKFSTUDIO-EDIT-001.md): Clicking a checkbox toggles one source character
- Relates to:
  - [SwRS-MDOKFSTUDIO-EDIT-001](../editing/SwRS-MDOKFSTUDIO-EDIT-001.md): Clicking a checkbox toggles one source character
  - [SwRS-MDOKFSTUDIO-GFM-016](../gfm/SwRS-MDOKFSTUDIO-GFM-016.md): A task list item renders as a checkbox with its source position
<!-- okf:links:end -->
