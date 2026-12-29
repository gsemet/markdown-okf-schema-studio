---
type: StRS
id: StRS-MDOKFSTUDIO-TABLE-004
uuid: b3ec55fb-0d3b-4731-989b-a33159382be4
title: "A writer sees and edits table rows and columns from a table bar"
description: "While a writer edits a table cell, Markdown OKF Studio SHALL show a
  labelled table bar above the table with the position of the selected cell, keep
  it in view for a tall table, and let its row and column buttons add or remove the
  neighbouring row or column."
project: markdown-okf-schema-studio
scope: tables
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Add a row below the selected one
- id: S2
  title: Delete a row
user_need: "A writer needs labelled table actions and the position of the selected
  cell above the table so that rows and columns can be added or deleted without losing
  the place."
derived_by:
- SwRS-MDOKFSTUDIO-TABLE-001
- SwRS-MDOKFSTUDIO-TABLE-009
- SwRS-MDOKFSTUDIO-TABLE-010
- SwRS-MDOKFSTUDIO-TABLE-011
- SwRS-MDOKFSTUDIO-TABLE-028
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/tables.test.ts
accepted_in_files:
- test/integration/tableStructureReal.ts
---

## A writer sees and edits table rows and columns from a table bar

### Normative behavior

While a writer edits a table cell, Markdown OKF Studio SHALL show a labelled table bar above the table with the position of the selected cell, keep it in view for a tall table, and let its row and column buttons add or remove the neighbouring row or column.

### Preserved stakeholder intent

A writer needs labelled table actions and the position of the selected cell above the table so that rows and columns can be added or deleted without losing the place.

### Rationale and constraints

- Writers expect the actions on a table to be visible, named and close to the cell they are editing.
- The writer always knows which header or row and which column the editor is in, adds or deletes a row or a column with one button and keeps typing where the writer was; the bar covers no row.
- The writer scrolls down a long table while editing with the row and column buttons within reach.
- The bar appears with the first cell editor of a table, stays while the writer moves between cells and is removed when the editor closes.
- It carries seven labelled buttons (Row above, Row below, Row −, Col left, Col right, Col −, List table) in three groups, and a status such as "Header · column 1 of 2" or "Row 1 of 2 · column 2 of 2".
- The header row, the last body row and the last column cannot be deleted from the bar.
- The bar stays just under the sticky band or the preview controls, never past the end of the table; it moves without moving the table text, and a bar that is very tall compared with the pane stays where it is.
- A bar that appears hidden under the sticky headings or the preview controls is scrolled into view when that does not push the selected cell out of the pane.
- Known issue: the separator before the cell formatting group can stay at the end of a line when the group wraps in a narrow pane.

### Use case diagram

The table bar appears with the cell editor and edits rows and columns.

```mermaid
sequenceDiagram
    actor Writer
    participant Preview
    participant VSCode as VS Code
    participant File
    Writer->>Preview: clicks a cell
    Preview-->>Writer: cell editor and the table bar with the position of the cell
    Writer->>Preview: presses Row below, Row above, Col left or Row −
    alt button disabled or model refuses
        Preview-->>Writer: nothing changed
    else edit accepted
        Preview->>VSCode: save the table edit
        VSCode->>File: table with the row or column changed
    end
```

### Main paths

#### Path S1: Add a row below the selected one

1. A table is shown in edit mode
   - SwRS-MDOKFSTUDIO-TABLE-001: the writer clicks a cell and the cell editor opens
2. The cell editor is open
   - SwRS-MDOKFSTUDIO-TABLE-009: a toolbar named Table row and column actions is created directly above the table and tells the position of the selected cell
   - Option SwRS-MDOKFSTUDIO-TABLE-011 (nominal): the bar rides down with a tall table and stays visible
   - Option SwRS-MDOKFSTUDIO-TABLE-028 (nominal): the bar paints above the row and column handles
3. The table bar is shown above the table
   - SwRS-MDOKFSTUDIO-TABLE-010: the writer presses Row below and an empty row is inserted after the selected one
   - Option SwRS-MDOKFSTUDIO-TABLE-010 (nominal): Row above inserts an empty row above a body row
   - Option SwRS-MDOKFSTUDIO-TABLE-010 (refusal): Row above on the header row
   - Option SwRS-MDOKFSTUDIO-TABLE-010 (nominal): Col left inserts an empty column to the left
   - Option SwRS-MDOKFSTUDIO-TABLE-010 (nominal): the buttons also edit a plain list-table
   - Option SwRS-MDOKFSTUDIO-TABLE-010 (refusal): disabled buttons and model refusals
4. An empty row is next to the selected one

#### Path S2: Delete a row

1. The table bar is shown above the table
   - SwRS-MDOKFSTUDIO-TABLE-010: the writer presses Row − and the selected row is deleted
2. The selected row is gone

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-TABLE-001](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-001.md): A click on a pipe table cell opens a cell editor in place
  - [SwRS-MDOKFSTUDIO-TABLE-009](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-009.md): A table bar above a pipe table or list-table shows the cell position
  - [SwRS-MDOKFSTUDIO-TABLE-010](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-010.md): The table bar buttons add and remove rows and columns
  - [SwRS-MDOKFSTUDIO-TABLE-011](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-011.md): The table bar stays visible while a cell editor is open
  - [SwRS-MDOKFSTUDIO-TABLE-028](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-028.md): The table bar paints above the row and column handles
<!-- okf:links:end -->
