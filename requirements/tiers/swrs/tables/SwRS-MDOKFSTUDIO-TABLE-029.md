---
type: SwRS
id: SwRS-MDOKFSTUDIO-TABLE-029
uuid: f2b86e65-c5d9-456f-bb87-89ab67792dcb
title: "A pipe table row splits into cells at every unescaped pipe"
description: "When a row of a pipe table is read into cells, Markdown OKF Studio SHALL
  accept rows with or without outer pipes, keep a pipe escaped with a backslash in
  its cell and split the cell at every other pipe, as the preview does."
project: markdown-okf-schema-studio
scope: tables
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TABLE-006
relates_to:
- SwRS-MDOKFSTUDIO-TABLE-014
scenarios:
- id: S1
  title: Rows without outer pipes
- id: S2
  title: Trailing pipe after a backslash
- id: S3
  title: Escaped pipe
- id: S4
  title: Escaped pipe in backticks
- id: S5
  title: Unescaped pipe in backticks
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/markdownTable.ts
tested_in_files:
- test/page/modules/listTable.test.ts
- test/page/modules/markdownTable.test.ts
default_owner_email: gaetan@xeberon.net
---

## A pipe table row splits into cells at every unescaped pipe

### Normative behavior

When a row of a pipe table is read into cells, Markdown OKF Studio SHALL accept rows with or without outer pipes, keep a pipe escaped with a backslash in its cell and split the cell at every other pipe, as the preview does.

### Scenario S1 (nominal): Rows without outer pipes

- GIVEN the rows "a | b", "| a | b" and "a | b |"
- WHEN each is split
- THEN each gives the cells a and b

### Scenario S2 (boundary): Trailing pipe after a backslash

- GIVEN a row ending with \|
- WHEN it is split
- THEN the final pipe belongs to the last cell when the backslashes before it are odd in number

### Scenario S3 (nominal): Escaped pipe

- GIVEN a row "| Brake | x\|y |"
- WHEN it is parsed, and then written back unchanged
- THEN the cells are Brake and x\|y (the cell text holds the backslash) and the serialised row text is unchanged

### Scenario S4 (nominal): Escaped pipe in backticks

- GIVEN the row "| Brake | `a\|b` and x |"
- WHEN it is parsed for editing
- THEN the cells are Brake and `a\|b` and x (the preview shows a|b in the code span)

### Scenario S5 (boundary): Unescaped pipe in backticks

- GIVEN the row "| `x|y` | z |" under a two-column table
- WHEN it is parsed for editing
- THEN the pipe splits the cell, as it does in the preview (GFM): the row has three cells, of which the editor keeps the first two (the same cells as the preview) and the third, with the closing pipe, as the row tail, so the editor and the preview hold the same cells

### Verification notes

- Method: test/page/modules/markdownTable.test.ts (rows without outer pipes: rows without outer pipes stay parseable when an edge cell is emptied and rows with only one outer pipe stay parseable; escaped pipe and its round trip: pipe tables round-trip escaped cells and CRLF line endings; pipe in backticks: cellSegments returns the text between the delimiting pipes, offsets in the untrimmed line; an unescaped pipe inside a code span splits the cell as the preview does). The odd-backslash boundary is tested in test/page/modules/listTable.test.ts (`a closing pipe after an odd number of backslashes belongs to the last cell`). The preview rule was checked with markdown-it 14.3.3 and the project's myst-parser.
- Method: test/page/modules/markdownTablePreservation.test.ts (escaped pipe round trip: corpus entry escaped-and-code).
- Criteria: The cells produced by parse for each row form, and string equality after serialising.

### Related requirements

- SwRS-MDOKFSTUDIO-TABLE-014: the write-back that changes only the line an edit concerns

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TABLE-006](../../strs/tables/StRS-MDOKFSTUDIO-TABLE-006.md): A reviewer sees a table edit change only the lines it touches
- Relates to:
  - [SwRS-MDOKFSTUDIO-TABLE-014](SwRS-MDOKFSTUDIO-TABLE-014.md): Editing one pipe table cell changes exactly one line of the source
<!-- okf:links:end -->
