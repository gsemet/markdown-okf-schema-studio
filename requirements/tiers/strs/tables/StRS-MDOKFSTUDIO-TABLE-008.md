---
type: StRS
id: StRS-MDOKFSTUDIO-TABLE-008
uuid: d0d3d9b3-f24c-4cc7-a033-f3ad94279b68
title: A writer inserts and shapes a table from the palette
description: "When a writer chooses Table, HTML table, Column alignment or Table with
  caption in a block editor, Markdown OKF Studio SHALL insert the new table after the block that holds the caret, on its own lines, or change the table at the caret."
project: markdown-okf-schema-studio
scope: tables
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Insert a table and shape it
user_need: "A writer needs to insert a table of a chosen size, align a column, give
  a table a caption or turn it into an HTML table so that no Markdown has to be typed
  by hand."
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-078
- SwRS-MDOKFSTUDIO-TABLE-015
- SwRS-MDOKFSTUDIO-TABLE-016
- SwRS-MDOKFSTUDIO-TABLE-017
- SwRS-MDOKFSTUDIO-TABLE-018
supersedes: []
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/tables.test.ts
accepted_in_files:
- test/integration/realInput/tableInsertSlash.ts
---

## A writer inserts and shapes a table from the palette

### Normative behavior

When a writer chooses Table, HTML table, Column alignment or Table with caption in a block editor, Markdown OKF Studio SHALL insert the new table after the block that holds the caret, on its own lines, or change the table at the caret.

### Preserved stakeholder intent

A writer needs to insert a table of a chosen size, align a column, give a table a caption or turn it into an HTML table so that no Markdown has to be typed by hand.

### Rationale and constraints

- Writers expect a new table to need no hand-written pipes.
- The palette or the slash menu of a block editor offers Table, HTML table, Column alignment and Table with caption.
- Table inserts a pipe table of 1 to 9 rows and 1 to 9 columns (the header counts as a row) after the block that holds the caret and on its own lines; with the caret inside a pipe table, a `{list-table}` or an HTML table, the new table (Table, HTML table, Table with caption) goes after that table, or after the list or quote that holds it, and never splits it.
- Column alignment (GFM and MyST) rewrites only the delimiter cell of the caret's column; Table with caption (MyST) wraps the pipe table at the caret in a `{table}` directive.

### Use case diagram

Inserting a table from the slash menu and aligning a column.

```mermaid
sequenceDiagram
    actor Writer
    participant Editor as Block editor
    participant VSCode as VS Code
    participant File
    Writer->>Editor: types /tab, chooses 3 x 2 in the size grid
    Editor-->>Writer: a pipe table on its own lines, Column 1 selected
    Writer->>Editor: runs Column alignment, Center
    Editor-->>Writer: only the delimiter cell of the caret's column changes
    Writer->>Editor: saves the block
    Editor->>VSCode: save the block with the table
    VSCode->>File: the table is written after the block
```

### Main paths

#### Path S1: Insert a table and shape it

1. A block text box is open in edit mode
   - SwRS-MDOKFSTUDIO-TABLE-015: the writer runs Table with a size of R x C and a pipe table is inserted after the block that holds the caret
   - Option SwRS-MDOKFSTUDIO-TABLE-015 (refusal): a missing, malformed or out-of-range size
2. A pipe table is in the text
   - SwRS-MDOKFSTUDIO-TABLE-016: the writer runs Column alignment and only the delimiter cell of the caret's column is rewritten
   - Option SwRS-MDOKFSTUDIO-TABLE-017 (nominal): Table with caption wraps the pipe table in a table directive
   - Option SwRS-MDOKFSTUDIO-TABLE-018 (nominal): HTML table replaces the pipe table with an HTML table
3. The column is aligned

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-078](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-078.md): A palette popover opens in the frame and closes on Escape or typing
  - [SwRS-MDOKFSTUDIO-TABLE-015](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-015.md): The Table action inserts a pipe table of the chosen size
  - [SwRS-MDOKFSTUDIO-TABLE-016](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-016.md): Column alignment sets the colons of a pipe table column
  - [SwRS-MDOKFSTUDIO-TABLE-017](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-017.md): Table with caption wraps a pipe table in a table directive
  - [SwRS-MDOKFSTUDIO-TABLE-018](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-018.md): HTML table converts a pipe table or inserts an HTML table
<!-- okf:links:end -->
