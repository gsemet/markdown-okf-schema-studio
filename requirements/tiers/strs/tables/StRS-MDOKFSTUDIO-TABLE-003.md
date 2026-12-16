---
type: StRS
id: StRS-MDOKFSTUDIO-TABLE-003
uuid: 0d072fe2-90a8-479f-ad45-4023386f8c80
title: Tab, arrows and editing keys work in a table cell
description: When a writer presses Tab, Shift+Tab or an arrow key in a table
  cell editor, the Studio SHALL move the editor to the next cell in that
  direction, with Tab in the last cell adding a row, and for Home, End, undo,
  redo, select all or a wrapping marker act on the text of that cell only.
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
user_need: As a writer, I move through a table with the keyboard, cell by cell,
  and add a row by pressing Tab in the last cell; I use the keys I know in a
  cell and they edit the cell, not the page or the source document.
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-003
- SwRS-MDOKFSTUDIO-EDIT-015
- SwRS-MDOKFSTUDIO-TABLE-023
- SwRS-MDOKFSTUDIO-TABLE-024
- SwRS-MDOKFSTUDIO-TABLE-025
- SwRS-MDOKFSTUDIO-TABLE-026
default_owner_email: gaetan@xeberon.net
---

## Tab, arrows and editing keys work in a table cell

### Normative behavior

When a writer presses Tab, Shift+Tab or an arrow key in a table cell editor, the Studio SHALL move the editor to the next cell in that direction, with Tab in the last cell adding a row, and for Home, End, undo, redo, select all or a wrapping marker act on the text of that cell only.

### Preserved stakeholder intent

Writers expect the keyboard to be enough to fill a table.

As a writer, I move through a table with the keyboard, cell by cell, and add a row by pressing Tab in the last cell; I use the keys I know in a cell and they edit the cell, not the page or the source document.

### Rationale and constraints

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
   - Option SwRS-MDOKFSTUDIO-TABLE-024 (refusal): the final save cannot be posted
2. The editor is in the neighbouring cell

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-003](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-003.md): Edit-mode text box follows VS Code undo, redo, select-all and delete-line key bindings
  - [SwRS-MDOKFSTUDIO-EDIT-015](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-015.md): Marker keys wrap a selection; Home, End, select-all and undo stay in the text box
  - [SwRS-MDOKFSTUDIO-TABLE-023](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-023.md): Tab and the arrow keys move between table cells
  - [SwRS-MDOKFSTUDIO-TABLE-024](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-024.md): Tab in the last cell adds a row and shows the hint
  - [SwRS-MDOKFSTUDIO-TABLE-025](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-025.md): The cell left shows its typed text rendered
  - [SwRS-MDOKFSTUDIO-TABLE-026](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-026.md): The cell editor is revealed in the table's scroll box
<!-- okf:links:end -->
