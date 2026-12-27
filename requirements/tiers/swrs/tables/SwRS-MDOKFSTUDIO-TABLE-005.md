---
type: SwRS
id: SwRS-MDOKFSTUDIO-TABLE-005
uuid: 66db5b79-9e94-439d-ada6-2016694ef2f1
title: "A pipe table cell edit saves the whole table in one edit session"
description: "When a writer types in a cell editor of a pipe table and moves to another
  cell, Markdown OKF Studio SHALL keep every change of the session, so that the autosave
  carries the whole table and the session is one undo step."
project: markdown-okf-schema-studio
scope: tables
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TABLE-001
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-010
- SwRS-MDOKFSTUDIO-EDIT-013
scenarios:
- id: S1
  title: Typing in one cell
- id: S2
  title: Two cells edited
- id: S3
  title: Switch to a neighbouring cell
- id: S4
  title: Cell missing from the model
- id: S5
  title: Switch right after typing
- id: S6
  title: Switch with nothing typed
- id: S7
  title: The cell the editor leaves shows its rendered content again
- id: S8
  title: Editor closed
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/tableCellEditor.ts
tested_in_files:
- test/page/runtimeTableCellEditor.test.ts
- test/page/runtimeTableCellSession.test.ts
default_owner_email: gaetan@xeberon.net
---

## A pipe table cell edit saves the whole table in one edit session

### Normative behavior

When a writer types in a cell editor of a pipe table and moves to another cell, Markdown OKF Studio SHALL keep every change of the session, so that the autosave carries the whole table and the session is one undo step.

### Scenario S1 (nominal): Typing in one cell
- GIVEN a two-column table with two body rows and the editor in the first body cell
- WHEN the writer types a new text and the autosave fires
- THEN one non-final previewEditSave is posted whose editedText is the whole table with the new text in that cell and every other cell unchanged

### Scenario S2 (nominal): Two cells edited
- GIVEN text typed in one cell, then the editor moved to another cell where text is typed too
- WHEN the autosave of the second cell fires
- THEN editedText holds both changes

### Scenario S3 (nominal): Switch to a neighbouring cell
- GIVEN a cell editor open on the first body cell of a two-column table
- WHEN the writer clicks the other body cell of the same row
- THEN the editor sits in the new cell with its raw Markdown, no previewEditOpen was posted for the click, and later saves carry the same editId

### Scenario S4 (boundary): Cell missing from the model
- GIVEN a rendered cell whose position has no cell in the parsed table model
- WHEN the writer clicks it
- THEN the editor stays where it was

### Scenario S5 (nominal): Switch right after typing
- GIVEN text typed in a cell less than 400 ms ago
- WHEN the writer clicks another cell
- THEN a non-final previewEditSave with the typed text is posted immediately and the autosave timer is cleared

### Scenario S6 (boundary): Switch with nothing typed
- GIVEN a cell editor open with no change since the last post
- WHEN the writer clicks another cell
- THEN no previewEditSave is posted

### Scenario S7 (nominal): The cell the editor leaves shows its rendered content again
- GIVEN the editor on cell A and the writer clicks cell B
- WHEN the move is done
- THEN cell A has no selected mark and shows its original rendered content, and cell B carries the mark and hides its content

### Scenario S8 (boundary): Editor closed
- GIVEN the editor on cell B closed by Escape
- WHEN the page is inspected
- THEN no cell carries the selected mark

### Verification notes
- Method: test/page/runtimeTableCellEditor.test.ts ("table cell editing exposes row and column operations and saves the edited table" and "table editing switches cells without losing changes and finalizes before leaving the table" for typing in one cell, two cells edited, neighbouring cell switch and the selected mark of the left cell being null; "switching table cells posts the pending change immediately" for the switch right after typing).
- Method: test/page/runtimeTableCellSession.test.ts (typing in one table cell autosaves the whole table with only that cell changed; a click on the neighbouring cell moves the editor there within the same edit; a click on a rendered cell that the table model lacks leaves the editor where it was; only the cell that holds the editor is marked and hides its content).
- Method: visual scenarios table-editing/v02 to v05 (autosave of edits, one editor and one edit session).
- Criteria: editedText of the last save equals the serialised model with all typed changes. No new previewEditOpen after the switch and an unchanged editId across the session. The message of a switch is non-final, carries the typed text, and flushing the timers afterwards posts nothing more. Mark and content wrapper presence is checked for both cells after the move. The missing-cell boundary is asserted in test/page/runtimeTableCellSession.test.ts.

### Related requirements
- SwRS-MDOKFSTUDIO-EDIT-010: the 400 ms delay and the one-save-per-burst rule of the autosave.
- SwRS-MDOKFSTUDIO-EDIT-013: every host source edit is one undo step and renders once.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TABLE-001](../../strs/tables/StRS-MDOKFSTUDIO-TABLE-001.md): A writer edits a table cell in place and never loses the text
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-010](../editing/SwRS-MDOKFSTUDIO-EDIT-010.md): Typing is autosaved as the smallest single replacement
  - [SwRS-MDOKFSTUDIO-EDIT-013](../editing/SwRS-MDOKFSTUDIO-EDIT-013.md): A source edit made for the preview is one undo step and renders once
<!-- okf:links:end -->
