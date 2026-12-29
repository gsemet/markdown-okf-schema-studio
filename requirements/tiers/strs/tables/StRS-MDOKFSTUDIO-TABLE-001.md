---
type: StRS
id: StRS-MDOKFSTUDIO-TABLE-001
uuid: 43391917-cb2b-4d07-9f6e-80fe7087472d
title: A writer edits a table cell in place and never loses the text
description: "When a writer in edit mode clicks a cell of a pipe table, Markdown OKF
  Studio SHALL open an editor for the raw Markdown of that cell inside the cell, keep
  every change, and save the typed text before the preview leaves the document."
project: markdown-okf-schema-studio
scope: tables
req_lifecycle: approved
status: stable
approved_by: gaetan@xeberon.net
approved_at: '2026-12-17T22:30:00+01:00'
verified:
  by: human:gaetan@xeberon.net
  at: '2026-12-17T22:30:00+01:00'
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Edit one cell
- id: S2
  title: Edit a cell of a quoted table
user_need: "A writer needs to edit a table cell right where it is shown, without losing
  a change, so that the table keeps its layout and the text always reaches the document."
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-033
- SwRS-MDOKFSTUDIO-EDIT-035
- SwRS-MDOKFSTUDIO-EDIT-039
- SwRS-MDOKFSTUDIO-TABLE-001
- SwRS-MDOKFSTUDIO-TABLE-003
- SwRS-MDOKFSTUDIO-TABLE-005
- SwRS-MDOKFSTUDIO-TABLE-006
- SwRS-MDOKFSTUDIO-TABLE-007
- SwRS-MDOKFSTUDIO-TABLE-008
- SwRS-MDOKFSTUDIO-TABLE-019
- SwRS-MDOKFSTUDIO-TABLE-020
- SwRS-MDOKFSTUDIO-TABLE-021
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/tables.test.ts
accepted_in_files:
- test/integration/realInput/blockKeys.ts
- test/integration/realInput/tableInContainer.ts
---

## A writer edits a table cell in place and never loses the text

### Normative behavior

When a writer in edit mode clicks a cell of a pipe table, Markdown OKF Studio SHALL open an editor for the raw Markdown of that cell inside the cell, keep every change, and save the typed text before the preview leaves the document.

### Preserved stakeholder intent

A writer needs to edit a table cell right where it is shown, without losing a change, so that the table keeps its layout and the text always reaches the document.

### Rationale and constraints

- Writers expect a table to be edited where it is shown, one cell at a time, with the same safety as a block editor.
- A cell grows to fit its text while the table keeps its layout; the text is saved shortly after typing stops; every change is kept when the writer moves to another cell; Enter, Done or leaving the cell commits it; Escape or Cancel drops the text.
- The writer moves between cells without losing a change, goes back to the previous text with Escape or Cancel, and finds the text in the document after following a link, pressing Back or switching tab; the writer is told why a cell could not be opened or saved.
- A cell the writer did not change leaves the document untouched, and the preview never silently does nothing when the host refuses.
- The editor shows the raw Markdown of the cell, for example `**y**`, not the rendered text.
- Only a well-formed pipe table opens a cell editor; any other table source (a `{list-table}`, an HTML table, a `{table}` directive block, a malformed delimiter row) opens the whole block in the raw Markdown editor instead.
- Every save carries the whole table, not only the edited cell.
- The writer keeps one editing session for all the cells visited in one table, so the whole session is one undo step in the document.
- After a save, the table is put back at the same place on screen.
- A cell editor never stays open without the focus: leaving the text box for anything outside the cell editor, its Done and Cancel buttons and the table bar commits the cell.
- A click on a block outside the table saves the cell first and opens the other block afterwards.
- A cell cannot contain a line break typed by keyboard: Enter always finishes the cell.
- Escape works wherever the focus is while a cell editor is open, but not during an input-method (IME) composition.
- Nothing is saved after a cancel, and a later loss of focus changes nothing.
- The text is saved before the navigation.
- Turning edit mode off while a cell is open saves the cell like Done.
- When the page is hidden or closed, typing that is still waiting to be saved is sent at once; the editor is not closed because the page is going away.
- Edit mode is available whatever the trust, so the cell editor opens in Restricted Mode and for a standalone file.
- The refusal message is shown in the status line of the editor: in the table bar once the cell text box exists, and in the cell editor while the source is loading; the navigation that waited for the save does not carry on.

### Use case diagram

Editing a table cell in place, moving between cells and finishing.

```mermaid
sequenceDiagram
    actor Writer
    participant Cell as Cell editor
    participant VSCode as VS Code
    participant File
    Writer->>Cell: clicks a cell of a pipe table in edit mode
    Cell-->>Writer: raw Markdown of the cell, the table keeps its layout
    Writer->>Cell: types
    Cell->>VSCode: autosave of the whole table
    VSCode->>File: the table with the typed text
    Writer->>Cell: Tab moves to the next cell, the change kept
    alt Enter, Done or a click away
        Cell->>VSCode: commit of the cell
        VSCode->>File: final text of the table
    else Escape or Cancel
        Cell-->>Writer: the cell goes back to what it was
    else save refused
        VSCode-->>Cell: reason
        Cell-->>Writer: reason in the table bar, typed text kept
    end
```

### Main paths

#### Path S1: Edit one cell

1. A pipe table is shown in edit mode
   - SwRS-MDOKFSTUDIO-TABLE-001: the writer clicks a body cell and an editor named Markdown table cell editor opens in the cell with its raw Markdown
   - Option SwRS-MDOKFSTUDIO-TABLE-001 (refusal): with edit mode off no editor opens
2. The cell editor is open
   - SwRS-MDOKFSTUDIO-TABLE-005: the writer types and each change is remembered in the table model, so the autosave carries the whole table
   - Option SwRS-MDOKFSTUDIO-TABLE-008 (refusal): a host refusal is shown in the cell and the typed text stays
   - Option SwRS-MDOKFSTUDIO-TABLE-019 (nominal): an outside undo, redo or revert over the table closes the editor without saving
3. The typed text is in the table model
   - SwRS-MDOKFSTUDIO-TABLE-006: the writer presses Enter or Done, or leaves the cell, and the cell is committed
   - Option SwRS-MDOKFSTUDIO-TABLE-006 (boundary): an unchanged cell closes without a save
   - Option SwRS-MDOKFSTUDIO-TABLE-007 (nominal): Escape closes the editor and drops the text typed in that cell
4. The cell is committed and the editor is closed

#### Path S2: Edit a cell of a quoted table

1. A pipe table inside a blockquote, a GFM alert or a MyST admonition is shown in edit mode
   - SwRS-MDOKFSTUDIO-TABLE-021: the writer clicks a cell and the cell editor opens, the prefix of the table kept
2. The cell editor is open

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-033](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-033.md): Open editors are saved before the page hides or leaves the document
  - [SwRS-MDOKFSTUDIO-EDIT-035](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-035.md): Opening, saving and closing an editor keep the reading position
  - [SwRS-MDOKFSTUDIO-EDIT-039](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-039.md): A late-opening editor leaves the focus in the field that took it
  - [SwRS-MDOKFSTUDIO-TABLE-001](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-001.md): A click on a pipe table cell opens a cell editor in place
  - [SwRS-MDOKFSTUDIO-TABLE-003](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-003.md): A pipe table cell editor wraps its text in the block editor font
  - [SwRS-MDOKFSTUDIO-TABLE-005](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-005.md): A pipe table cell edit saves the whole table in one edit session
  - [SwRS-MDOKFSTUDIO-TABLE-006](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-006.md): A pipe table cell edit commits on Enter, Done or leaving the cell
  - [SwRS-MDOKFSTUDIO-TABLE-007](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-007.md): Escape closes a pipe table cell editor and drops only that cell text
  - [SwRS-MDOKFSTUDIO-TABLE-008](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-008.md): A refused pipe table cell edit shows its reason and keeps the text
  - [SwRS-MDOKFSTUDIO-TABLE-019](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-019.md): A change outside the preview closes the cell editor of its table
  - [SwRS-MDOKFSTUDIO-TABLE-020](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-020.md): A spreadsheet paste into a table cell fills the cells from that cell
  - [SwRS-MDOKFSTUDIO-TABLE-021](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-021.md): A pipe table in a quote or an admonition is edited cell by cell
<!-- okf:links:end -->
