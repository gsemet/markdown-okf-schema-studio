---
type: StRS
id: StRS-MDOKFSTUDIO-TABLE-003
uuid: 0d072fe2-90a8-479f-ad45-4023386f8c80
title: "A writer moves through table cells and edits them with the keyboard"
description: "When a writer presses Tab, Shift+Tab or an arrow key in a table cell
  editor, Markdown OKF Studio SHALL move the editor to the next cell in that direction,
  adding a row after Tab in the last cell, and let editing keys act on the text of
  that cell only."
project: markdown-okf-schema-studio
scope: tables
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Move through the cells with the keyboard
user_need: "A writer needs to move through a table and edit its cells with the keyboard
  so that the keys known from a text box act on the cell, not on the page or the source
  document."
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-003
- SwRS-MDOKFSTUDIO-EDIT-015
- SwRS-MDOKFSTUDIO-TABLE-023
- SwRS-MDOKFSTUDIO-TABLE-024
- SwRS-MDOKFSTUDIO-TABLE-025
- SwRS-MDOKFSTUDIO-TABLE-026
- SwRS-MDOKFSTUDIO-TABLE-030
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/tables.test.ts
accepted_in_files:
- test/integration/realInput/editorWidgets.ts
---

## A writer moves through table cells and edits them with the keyboard

### Normative behavior

When a writer presses Tab, Shift+Tab or an arrow key in a table cell editor, Markdown OKF Studio SHALL move the editor to the next cell in that direction, adding a row after Tab in the last cell, and let editing keys act on the text of that cell only.

### Preserved stakeholder intent

A writer needs to move through a table and edit its cells with the keyboard so that the keys known from a text box act on the cell, not on the page or the source document.

### Rationale and constraints

- Writers expect the keyboard to be enough to fill a table: a row is added by pressing Tab in the last cell.
- Home, End, undo, redo, select all and a wrapping marker act on the text of that cell only.
- Tab and Shift+Tab wrap across rows, the header row included; the arrow keys leave the cell only at the edge of its text, so the caret still moves inside the text.
- With no cell in the arrow direction the key falls to block-to-block navigation: the neighbouring block opens for editing.
- The arrow keys stay native with a selection, with Shift, Alt, Cmd or Ctrl held and during an IME composition.
- Home and End move the caret to the start or end of the cell text and do not scroll the page or a wide table.
- Undo, redo, select all, wrapping a selection with a marker and keeping handled keys away from VS Code work in a cell as in any text box of the block editor, and are specified there (see SwRS-MDOKFSTUDIO-EDIT-015); keys the editor does not use, such as Ctrl+Tab, still reach VS Code.

### Use case diagram

The cell editor moves between cells with Tab and the arrow keys.

```mermaid
stateDiagram-v2
    [*] --> CellEditor: cell editor open
    CellEditor --> NextCell: Tab
    CellEditor --> PreviousCell: Shift+Tab
    CellEditor --> NeighbourCell: arrow key at the edge of the text
    CellEditor --> NewRow: Tab in the last cell adds a row
    NextCell --> CellEditor
    PreviousCell --> CellEditor
    NeighbourCell --> CellEditor
    NewRow --> CellEditor
```

### Main paths

#### Path S1: Move through the cells with the keyboard

1. A cell editor is open
   - SwRS-MDOKFSTUDIO-TABLE-023: the writer presses Tab, Shift+Tab or an arrow key at the edge of the text and the editor moves to the next, previous or neighbouring cell
   - Option SwRS-MDOKFSTUDIO-TABLE-024 (nominal): Tab in the last cell adds a row
   - Option SwRS-MDOKFSTUDIO-TABLE-030 (nominal): the last cell shows the Tab new row hint
   - Option SwRS-MDOKFSTUDIO-TABLE-024 (refusal): the final save cannot be posted
2. The editor is in the neighbouring cell

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-003](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-003.md): Edit-mode text boxes follow the VS Code editing key bindings
  - [SwRS-MDOKFSTUDIO-EDIT-015](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-015.md): Keys in the editor text box wrap, move the caret and undo natively
  - [SwRS-MDOKFSTUDIO-TABLE-023](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-023.md): Tab and the arrow keys move the cell editor between table cells
  - [SwRS-MDOKFSTUDIO-TABLE-024](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-024.md): Tab in the last cell of a pipe table adds a row
  - [SwRS-MDOKFSTUDIO-TABLE-025](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-025.md): A cell the editor leaves shows the text just typed
  - [SwRS-MDOKFSTUDIO-TABLE-026](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-026.md): The cell editor is revealed in the scroll box of a wide table
  - [SwRS-MDOKFSTUDIO-TABLE-030](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-030.md): The last cell of a pipe table shows the Tab new row hint
<!-- okf:links:end -->
