---
type: StRS
id: StRS-MDOKFSTUDIO-TABLE-002
uuid: 5cb21c3e-3400-4504-af28-31691e903327
title: "A writer moves a table row or column by its handle in edit mode"
description: "While a writer edits a document, Markdown OKF Studio SHALL show a handle
  beside each body row and above each column of a table, so that dragging a handle
  or using the keyboard reorders the rows or columns as one undoable edit."
project: markdown-okf-schema-studio
scope: tables
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Move a row
- id: S2
  title: Move a column
user_need: "A writer needs to reorder the rows and columns of a table with a handle
  or the keyboard so that no cutting and pasting of lines or cells is needed and one
  undo puts them back."
derived_by:
- SwRS-MDOKFSTUDIO-TABLE-002
- SwRS-MDOKFSTUDIO-TABLE-004
- SwRS-MDOKFSTUDIO-TABLE-027
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/tables.test.ts
accepted_in_files:
- test/integration/tableMoves.ts
---

## A writer moves a table row or column by its handle in edit mode

### Normative behavior

While a writer edits a document, Markdown OKF Studio SHALL show a handle beside each body row and above each column of a table, so that dragging a handle or using the keyboard reorders the rows or columns as one undoable edit.

### Preserved stakeholder intent

A writer needs to reorder the rows and columns of a table with a handle or the keyboard so that no cutting and pasting of lines or cells is needed and one undo puts them back.

### Rationale and constraints

- Writers expect to reorder the rows and the columns of a table the way they reorder the items of a list: grab a handle and drop the row or the column where it belongs.
- Only the body rows of a pipe table or a `{list-table}` move; the header rows stay in place. An HTML table and a captioned `{table}` show no handle.
- The handle is the same mark as the one of the frontmatter list editor; it sits just left of the table, outside it, centred on its row, and shows in edit mode only.
- The handle of a column is the same mark, turned; it sits just above the table, outside its cells, centred on its column. Only a pipe table and a `{list-table}` show them.
- A move is one edit of the document, so one undo reverts it.

### Use case diagram

Moving a body row or a column by its handle.

```mermaid
sequenceDiagram
    actor Writer
    participant Preview
    participant VSCode as VS Code
    participant File
    Writer->>Preview: drags a row or column handle, or presses Alt+arrow
    Preview->>VSCode: move the row or column
    alt table or state without a move
        VSCode-->>Preview: refused
    else move accepted
        VSCode->>File: one source edit, header rows kept
        Preview-->>Writer: row or column at its new position
    end
```

### Main paths

#### Path S1: Move a row

1. A table is shown in edit mode with a handle beside each body row
   - SwRS-MDOKFSTUDIO-TABLE-002: the writer drags the handle onto another row, or presses Alt+Up or Alt+Down, and the row moves as one source edit with the header rows kept
   - Option SwRS-MDOKFSTUDIO-TABLE-002 (refusal): a table or state without a row move
2. The row is at its new position

#### Path S2: Move a column

1. A table is shown in edit mode with a handle above each column
   - SwRS-MDOKFSTUDIO-TABLE-004: the writer drags the handle onto another column, or presses Alt+Left or Alt+Right, and the column moves
   - Option SwRS-MDOKFSTUDIO-TABLE-004 (refusal): a table or state without a column move
2. The column is at its new position

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-TABLE-002](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-002.md): A row handle reorders the body rows of a pipe table or a list-table
  - [SwRS-MDOKFSTUDIO-TABLE-004](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-004.md): A column handle reorders the columns of a pipe table or a list-table
  - [SwRS-MDOKFSTUDIO-TABLE-027](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-027.md): A content patch keeps the move handles of the tables it kept
<!-- okf:links:end -->
