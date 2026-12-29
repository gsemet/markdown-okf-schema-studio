---
type: StRS
id: StRS-MDOKFSTUDIO-TABLE-007
uuid: c3fef617-e302-4841-878c-a06fada2f3c3
title: A writer formats the text of a table cell
description: "When a writer applies an inline format in a table cell editor, Markdown
  OKF Studio SHALL change only the text of that cell and save the cell with its formatted
  text."
project: markdown-okf-schema-studio
scope: tables
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Format the text of a cell
user_need: "A writer needs to format text in a table cell from the bar, with a shortcut
  or from the slash menu so that it is as simple as in a paragraph and the table keeps
  its shape."
derived_by:
- SwRS-MDOKFSTUDIO-TABLE-006
- SwRS-MDOKFSTUDIO-TABLE-012
- SwRS-MDOKFSTUDIO-TABLE-013
supersedes: []
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/tables.test.ts
accepted_in_files:
- test/integration/realInput/blockKeys.ts
---

## A writer formats the text of a table cell

### Normative behavior

When a writer applies an inline format in a table cell editor, Markdown OKF Studio SHALL change only the text of that cell and save the cell with its formatted text.

### Preserved stakeholder intent

A writer needs to format text in a table cell from the bar, with a shortcut or from the slash menu so that it is as simple as in a paragraph and the table keeps its shape.

### Rationale and constraints

- Writers expect formatting a cell to be as simple as formatting a paragraph.
- Bold, italic, a link, a colour or another inline format applies from the Cell formatting group of the table bar, a shortcut or the slash menu of the cell, and keeps the row intact.
- The cell formatting group joins the table bar after a separator and offers only the actions that make sense in a cell (never block-only actions).
- A pipe typed in a cell is saved escaped; text inserted from the bar or pasted into the cell cannot split the row.

### Use case diagram

Formatting the text of a cell and saving it.

```mermaid
sequenceDiagram
    actor Writer
    participant Cell as Cell editor
    participant VSCode as VS Code
    participant File
    Writer->>Cell: selects text, presses Bold or Cmd/Ctrl+B
    Cell-->>Writer: the cell text is formatted, the row stays whole
    Writer->>Cell: presses Enter or Done
    Cell->>VSCode: save the table with the cell text
    VSCode->>File: the row of the cell changes, pipes escaped
```

### Main paths

#### Path S1: Format the text of a cell

1. A cell editor is open
   - SwRS-MDOKFSTUDIO-TABLE-012: the writer presses a button of the Cell formatting group of the table bar and it applies to the cell text
   - Option SwRS-MDOKFSTUDIO-TABLE-012 (refusal): a block-only shortcut does nothing in the cell
   - Option SwRS-MDOKFSTUDIO-TABLE-012 (nominal): the slash menu of a cell offers the commands allowed in a cell
2. The cell text is formatted
   - SwRS-MDOKFSTUDIO-TABLE-006: the writer presses Enter or Done and the cell is committed
   - Option SwRS-MDOKFSTUDIO-TABLE-013 (nominal): pipes of link text and URL inserted from the bar are written as \|
3. The cell is saved with its formatted text

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-TABLE-006](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-006.md): A pipe table cell edit commits on Enter, Done or leaving the cell
  - [SwRS-MDOKFSTUDIO-TABLE-012](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-012.md): The table bar adds a Cell formatting group while a cell editor is open
  - [SwRS-MDOKFSTUDIO-TABLE-013](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-013.md): A pipe table cell escapes pipes and turns line breaks into spaces
<!-- okf:links:end -->
