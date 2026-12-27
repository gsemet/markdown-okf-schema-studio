---
type: SwRS
id: SwRS-MDOKFSTUDIO-TABLE-014
uuid: 93f706a7-9982-424b-8619-a29974736140
title: "Editing one pipe table cell changes exactly one line of the source"
description: "When a writer edits a pipe table by a cell edit, a row insertion or
  a row deletion, Markdown OKF Studio SHALL change only the line the edit concerns,
  and give back exactly the original text when nothing changed."
project: markdown-okf-schema-studio
scope: tables
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TABLE-005
- StRS-MDOKFSTUDIO-TABLE-006
depends_on: []
relates_to:
- SwRS-MDOKFSTUDIO-TABLE-029
scenarios:
- id: S1
  title: Unchanged table gives back the original text
- id: S2
  title: One edited cell changes one line
- id: S3
  title: The edited cell keeps its leading whitespace and its width
- id: S4
  title: Any single cell edit parses again with that cell
- id: S5
  title: A new row takes the style of a neighbouring body row
- id: S6
  title: Deleting a row removes exactly one line
- id: S7
  title: The header row is not deleted
- id: S8
  title: Edge cells of rows without outer pipes and indented tables
- id: S9
  title: A row with text after its closing pipe
- id: S15
  title: Text after the closing pipe of a body row
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/markdownTable.ts
tested_in_files:
- test/integration/realInput/blockKeys.ts
- test/page/modules/markdownTable.test.ts
- test/page/modules/markdownTablePreservation.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## Editing one pipe table cell changes exactly one line of the source

### Normative behavior

When a writer edits a pipe table by a cell edit, a row insertion or a row deletion, Markdown OKF Studio SHALL change only the line the edit concerns, and give back exactly the original text when nothing changed.

### Scenario S1 (nominal): Unchanged table gives back the original text

| Table written back with no change | Outcome |
| --- | --- |
| compact | output equals the input |
| padded | output equals the input |
| no spaces | output equals the input |
| aligned | output equals the input |
| no outer pipes | output equals the input |
| escaped pipe and pipe in a code span | output equals the input |
| indented | output equals the input |
| CRLF line endings | output equals the input |
| wider than the padding | output equals the input |
| CRLF table with an escaped pipe and a pipe in a code span | output equals the input |

### Scenario S2 (nominal): One edited cell changes one line

- GIVEN a padded table and a compact table, one body cell edited in each
- WHEN the table is written back
- THEN one line is removed and one line is added, and it is the edited row; every other line, the delimiter row included, is verbatim
- GIVEN the same two tables in a real window with the edit saved by Enter
- WHEN the buffer is compared with the original
- THEN the diff is one line

### Scenario S3 (nominal): The edited cell keeps its leading whitespace and its width

| Edit | Outcome |
| --- | --- |
| the padded cell "| first    |" edited to a slightly longer value | the value fills the original cell width with trailing spaces, at least one |
| the same cell edited to a much longer value | the value gets one trailing space |
| a cell emptied, in a padded table | the table keeps its padding |
| an empty cell filled, in a padded table | the table keeps its padding |
| a cell emptied, in a compact table | the cell keeps its width, as spaces only: a one-letter value with a space on each side leaves three spaces |
| an empty cell filled, in a compact table | one space before the value, then spaces up to the width of the empty cell, at least one |

### Scenario S4 (boundary): Any single cell edit parses again with that cell

| Input | Outcome |
| --- | --- |
| each header and body cell of every corpus table set to "" (the delimiter row is skipped) | the rows equal the edited model and at most one line changed |
| the same cells set to "x" | the rows equal the edited model and at most one line changed |
| the same cells set to a typed pipe between a and b | the pipe is saved escaped, the rows equal the edited model and at most one line changed |
| a cell set to the value it already holds | no line changes |

### Scenario S5 (nominal): A new row takes the style of a neighbouring body row

- GIVEN a padded table and a row inserted after the first body row
- WHEN the table is written back
- THEN one padded line is added, with the padding of the nearest preceding body row, else the nearest following body row, else the header row
- GIVEN a table written "a | b" without outer pipes and a row inserted after the first body row
- WHEN the table is written back
- THEN one parseable line "|  |  |" is added (the row is written with outer pipes) and the table parses again with the new empty row

### Scenario S6 (nominal): Deleting a row removes exactly one line

- GIVEN a compact table and its first body row deleted
- WHEN the table is written back
- THEN one line is removed and none is added and the other lines are verbatim

### Scenario S7 (refusal): The header row is not deleted

- GIVEN the header row selected
- WHEN a deletion is requested from the model
- THEN nothing is deleted

### Scenario S8 (boundary): Edge cells of rows without outer pipes and indented tables

| Input | Outcome |
| --- | --- |
| a table "a \| b" over "c \| d" with the first cell of the body row emptied | that row alone is rewritten canonically, keeping its indentation, the table parses with an empty cell and one line changed |
| the same table with the last cell of the body row emptied | that row alone is rewritten canonically, the table parses with an empty cell and one line changed |
| rows with a leading pipe only or a trailing pipe only and an edge cell emptied | the table still parses with the empty cell |
| a table whose rows are indented and one cell edited | only the edited row changes and its indentation is unchanged |
| the same indented table after Col + | the indentation is lost (see SwRS-MDOKFSTUDIO-TABLE-010) |

### Scenario S9 (boundary): A row with text after its closing pipe

- GIVEN a table whose body row ends with a tail such as " ^row-a" after its closing pipe
- WHEN one cell of that row is edited
- THEN only that row's line changes and the tail stays at its end, and the table without an edit serialises to the same bytes, CRLF included

### Scenario S15 (boundary): Text after the closing pipe of a body row

- GIVEN a body row of a table of two columns with more cells than the header, such as "| alpha | 1 | ^row-a", "| alpha | 1 | {#row-c}", "| alpha | 1 | <!-- keep -->" or "| a | b | c |"
- WHEN it is parsed for editing
- THEN the row has the header's two cells and a tail: the text after the closing pipe of the last column, kept verbatim ("| alpha | 1 |" and " ^row-a"; "| a | b |" and " c |"); the preview ignores the extra cells, as GFM does, and the serialised table is unchanged
- GIVEN the same extra cell in the header or in the delimiter row
- WHEN the table is parsed
- THEN it is no pipe table of the editor, as it is none in the preview

### Verification notes

- Method: test/page/modules/markdownTablePreservation.test.ts (unchanged table: round trip preserves the source, one per corpus table; one edited cell: one-cell edit changes exactly one line, padded, compact, indented and wider-than-padding, and lineDelta reports one removed and one added line; width: padded and wider-than-padding; any single cell edit: every single-cell edit reparses and changes at most one line; edge cell and indentation scenarios).
- Method: test/page/modules/markdownTable.test.ts (unchanged table: pipe tables round-trip escaped cells and CRLF line endings; width: a shrinking value in a padded table keeps the original cell width, and filling an empty cell keeps the table's padding, which also checks an emptied and a filled cell of a compact table; new row: inserting a row after the first body row of a padded table adds one padded line and inserting a row into a table without outer pipes adds one parseable row; deleting the first body row of a compact table removes exactly one line; edge cells: rows without outer pipes stay parseable when an edge cell is emptied and rows with only one outer pipe stay parseable). The header refusal is tested by `table tools cannot delete the header, final body row, or final column`.
- Method: test/integration/realInput/blockKeys.ts (real window, scenarioTableMinimalDiff, ids table-editing/r02-padded-table-minimal-diff and table-editing/r03-compact-table-minimal-diff).
- Method: test/page/modules/markdownTable.test.ts (a cell edit of a row with a tail changes only that cell and keeps the tail).
- Method: test/page/modules/markdownTable.test.ts (rows without outer pipes: rows without outer pipes stay parseable when an edge cell is emptied and rows with only one outer pipe stay parseable; escaped pipe and its round trip: pipe tables round-trip escaped cells and CRLF line endings; pipe in backticks: cellSegments returns the text between the delimiting pipes, offsets in the untrimmed line; an unescaped pipe inside a code span splits the cell as the preview does). The odd-backslash boundary is tested in test/page/modules/listTable.test.ts (`a closing pipe after an odd number of backslashes belongs to the last cell`). The preview rule was checked with markdown-it 14.3.3 and the project's myst-parser.
- Method: test/page/modules/markdownTable.test.ts (a body row with text after its closing pipe is a row of the header's columns with a tail, LF and CRLF, tail kinds ^id, {#id}, an HTML comment and an extra cell; a header or delimiter row with an extra cell and a short body row refused).
- Criteria: String equality for every table of the corpus, one removed and one added line per cell edit, the added line text for a new row, a line delta of one removed and zero added lines for a deletion, and the reparsed rows for the pipe and edge cell cases.

### Related requirements

- SwRS-MDOKFSTUDIO-TABLE-010: the Row and Column buttons, which add and remove rows and columns and rewrite the table.
- SwRS-MDOKFSTUDIO-TABLE-029: how a row is split into cells

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TABLE-005](../../strs/tables/StRS-MDOKFSTUDIO-TABLE-005.md): A writer converts a table between pipe, list-table and HTML forms
  - [StRS-MDOKFSTUDIO-TABLE-006](../../strs/tables/StRS-MDOKFSTUDIO-TABLE-006.md): A reviewer sees a table edit change only the lines it touches
- Relates to:
  - [SwRS-MDOKFSTUDIO-TABLE-029](SwRS-MDOKFSTUDIO-TABLE-029.md): A pipe table row splits into cells at every unescaped pipe
<!-- okf:links:end -->
