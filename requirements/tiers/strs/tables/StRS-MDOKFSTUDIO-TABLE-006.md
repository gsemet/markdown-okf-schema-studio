---
type: StRS
id: StRS-MDOKFSTUDIO-TABLE-006
uuid: 6577b070-a697-4be3-996f-fdc986e32512
title: "A reviewer sees a table edit change only the lines it touches"
description: "When a writer saves a table edit, Markdown OKF Studio SHALL change only
  the lines the edit touched, keeping the padding, alignment, escaping, indentation
  and line endings of the table."
project: markdown-okf-schema-studio
scope: tables
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-036
scenarios:
- id: S1
  title: Save a cell edit
user_need: "A reviewer needs a one-cell edit to give a one-line diff so that the layout
  of the table in the source stays the one the author wrote."
derived_by:
- SwRS-MDOKFSTUDIO-TABLE-014
- SwRS-MDOKFSTUDIO-TABLE-029
supersedes: []
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/tables.test.ts
accepted_in_files:
- test/integration/realInput/blockKeys.ts
---

## A reviewer sees a table edit change only the lines it touches

### Normative behavior

When a writer saves a table edit, Markdown OKF Studio SHALL change only the lines the edit touched, keeping the padding, alignment, escaping, indentation and line endings of the table.

### Preserved stakeholder intent

A reviewer needs a one-cell edit to give a one-line diff so that the layout of the table in the source stays the one the author wrote.

### Rationale and constraints

- The reviewer sees a one-line diff for a one-cell edit.
- Saving an unchanged table gives back the original text byte for byte for compact, padded, no-spaces, aligned, no-outer-pipes, escaped, indented, CRLF and wider-than-padding tables.
- A column button keeps the padding, the indentation and the outer pipes of every line, and a pipe inside a code span splits a cell in the editor as it does in the preview.

### Use case diagram

Saving a cell edit changes only the line of the cell.

```mermaid
sequenceDiagram
    actor Writer
    participant Preview
    participant VSCode as VS Code
    participant File
    Writer->>Preview: edits one cell of a pipe table
    Preview->>VSCode: save the table
    VSCode->>File: only the line of that cell changes
    Note over File: an unchanged table gives back the original text
```

### Main paths

#### Path S1: Save a cell edit

1. A cell editor is open in a pipe table
   - SwRS-MDOKFSTUDIO-TABLE-014: the writer edits one cell and only the line of that cell changes in the source
   - Option SwRS-MDOKFSTUDIO-TABLE-014 (nominal): an unchanged table gives back the original text
   - Option SwRS-MDOKFSTUDIO-TABLE-029 (nominal): a row splits into cells at every unescaped pipe
   - Option SwRS-MDOKFSTUDIO-EDIT-036 (boundary): the line endings of the document are kept
2. Only the line of the cell is changed

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-TABLE-014](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-014.md): Editing one pipe table cell changes exactly one line of the source
  - [SwRS-MDOKFSTUDIO-TABLE-029](../../swrs/tables/SwRS-MDOKFSTUDIO-TABLE-029.md): A pipe table row splits into cells at every unescaped pipe
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-036](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-036.md): Preview edits keep the line endings of the document
<!-- okf:links:end -->
