---
type: SwRS
id: SwRS-MDOKFSTUDIO-TABLE-008
uuid: e9a5bf83-a30b-46c5-8f0f-d47a93957a29
title: "A refused pipe table cell edit shows its reason and keeps the text"
description: "If the host refuses the opening or the save of a cell editor of a pipe
  table, Markdown OKF Studio SHALL show the host message in the status line of the
  editor and keep the typed text."
project: markdown-okf-schema-studio
scope: tables
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TABLE-001
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-034
scenarios:
- id: S1
  title: Refused save
- id: S2
  title: Refused open
- id: S3
  title: Refused save before leaving the table
- id: S4
  title: Enter after the refusal
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/blockSourceEditor.ts
tested_in_files:
- test/page/fmtableReqTable.requirements.test.ts
- test/page/runtimeTableCellEditor.test.ts
default_owner_email: gaetan@xeberon.net
---

## A refused pipe table cell edit shows its reason and keeps the text

### Normative behavior

If the host refuses the opening or the save of a cell editor of a pipe table, Markdown OKF Studio SHALL show the host message in the status line of the editor and keep the typed text.

### Scenario S1 (refusal): Refused save
- GIVEN a cell edited and the host refusing the final save with a message
- WHEN the error answer arrives
- THEN the message shows in the table bar status

### Scenario S2 (refusal): Refused open
- GIVEN a cell editor waiting for the table source and the host answering with an error
- WHEN the answer arrives
- THEN the message replaces the loading status in the cell editor region and no text box is built
- The region has a Close button; Escape, Close and a click on any cell or block leave it (see SwRS-MDOKFSTUDIO-EDIT-034)

### Scenario S3 (refusal): Refused save before leaving the table
- GIVEN a cell edited, a click on a block outside the table pending and the host refusing the final save
- WHEN the error answer arrives
- THEN the pending navigation is dropped, the editor is no longer finishing and a later click on a cell of the table switches to it with the typed text kept

### Scenario S4 (nominal): Enter after the refusal
- GIVEN the same editor
- WHEN the writer presses Enter
- THEN a new final previewEditSave with the typed text is posted

### Verification notes
- Method: test/page/fmtableReqTable.requirements.test.ts ("a host refusal of a cell save shows in the table bar; a refused open replaces the loading status": refused save, refused open).
- Method: test/page/runtimeTableCellEditor.test.ts ("table editing switches cells without losing changes and finalizes before leaving the table": the cleared navigation, the switch to another cell, the kept text and the new final save: refused save before leaving the table, Enter after the refusal).
- Method: test/page/fmtableReqTable.requirements.test.ts (`a host refusal of a cell save shows in the table bar; a refused open replaces the loading status`, changed: the refused region now holds the reason and a Close button, which closes it).
- Criteria: The status text equals the host message. No pending navigation in the webview state after the error and the typed text in the next save.

### Related requirements
- SwRS-MDOKFSTUDIO-EDIT-034: a refused open or save of a block editor keeps the typed text and says why.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TABLE-001](../../strs/tables/StRS-MDOKFSTUDIO-TABLE-001.md): A writer edits a table cell in place and never loses the text
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-034](../editing/SwRS-MDOKFSTUDIO-EDIT-034.md): A refused open or save keeps the typed text and says why
<!-- okf:links:end -->
