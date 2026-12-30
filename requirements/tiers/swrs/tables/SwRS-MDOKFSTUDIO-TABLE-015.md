---
type: SwRS
id: SwRS-MDOKFSTUDIO-TABLE-015
uuid: ba0a58cd-426c-4217-9f71-3a3410cc1527
title: "The Table action inserts a pipe table of the chosen size"
description: "When a writer runs the Table action with a size of rows by columns in
  a block editor, Markdown OKF Studio SHALL insert a pipe table of that size after the block that holds the caret, with a header row, a delimiter row and empty body rows, and select
  its first header cell."
project: markdown-okf-schema-studio
scope: tables
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TABLE-008
depends_on: []
scenarios:
- id: S1
  title: 3 rows and 4 columns
- id: S2
  title: Size limits
- id: S3
  title: In the middle of a paragraph
- id: S4
  title: Caret inside a table
- id: S5
  title: After a line break, a blank line or a selection
- id: S6
  title: Missing, malformed or out-of-range size
- id: S7
  title: Where the Table action is offered
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/palette/paletteActions.ts
- src/page/modules/editActionHelpers.ts
- src/page/modules/sampleBlocks.ts
- src/page/modules/tableEditActions.ts
tested_in_files:
- test/integration/realInput/tableInsertSlash.ts
- test/page/modules/editActions.test.ts
- test/page/modules/editPalette.test.ts
- test/page/modules/sampleInsertion.test.ts
- test/page/modules/slashMenu.test.ts
- test/page/modules/tableInsertAfterTable.test.ts
default_owner_email: gaetan@xeberon.net
---

## The Table action inserts a pipe table of the chosen size

### Normative behavior

When a writer runs the Table action with a size of rows by columns in a block editor, Markdown OKF Studio SHALL insert a pipe table of that size after the block that holds the caret, with a header row, a delimiter row and empty body rows, and select its first header cell.

### Scenario S1 (nominal): 3 rows and 4 columns
- GIVEN an empty block and the size 3x4
- WHEN the action runs
- THEN the table has 4 header cells, a delimiter row of 4 --- cells and 2 empty body rows, and "Column 1" is selected

### Scenario S2 (boundary): Size limits
| Size | Outcome |
| --- | --- |
| 1x1 | a header and its delimiter row only |
| 9x9 | 9 columns and 8 empty body rows |
| 1x9 | a table is inserted |

### Scenario S3 (nominal): In the middle of a paragraph
- GIVEN the caret inside a paragraph
- WHEN the action runs
- THEN the paragraph stays whole and the table goes on its own lines after its last line

### Scenario S4 (boundary): Caret inside a table
- GIVEN the caret in a row of a pipe table, a {list-table} or an HTML table, also one inside a list or a quote
- WHEN the action runs
- THEN the new table goes on its own lines after the last line of that table, or of the outermost list or quote that holds it, and the existing table stays whole

### Scenario S5 (boundary): After a line break, a blank line or a selection
- GIVEN the caret after a line break, or after a blank line, or with text selected
- WHEN the action runs
- THEN the table goes after the block that holds the caret or the selection, only the missing blank lines are added and a selection stays where it is

### Scenario S6 (refusal): Missing, malformed or out-of-range size
| Size | Outcome |
| --- | --- |
| none | no edit is produced |
| "3" | no edit is produced |
| "0x3" | no edit is produced |
| "3x10" | no edit is produced |
| "axb" | no edit is produced |

### Scenario S7 (boundary): Where the Table action is offered
| Palette mode or editor | Outcome |
| --- | --- |
| a block editor | Table is offered |
| a cell editor open, cell formatting group | Table is not offered (the scopes of the action are ["block"]) |
| a cell editor open, its slash menu | Table is not among the entries, while Emoji is |
| strict mode | Table |
| GFM mode | Table, HTML table and Column alignment; Table with caption, List table and Pipe table are not offered |
| MyST mode | all six: Table, HTML table, Column alignment, Table with caption, List table and Pipe table |

### Verification notes
- Method: test/page/modules/tableInsertAfterTable.test.ts (the caret in a pipe table, a list-table or an HTML table: the table goes after it); test/page/modules/editActions.test.ts (3x4, size limits 1x1 and 9x9, the first header cell selection, middle of a paragraph, after a line break or a blank line, selection kept, refused sizes, and the block-only scope: the table action is for blocks only; emoji is for blocks and cells). The strict, GFM and MyST mode rows and the block editor row are in test/page/modules/editPalette.test.ts (the table actions of the palette follow the mode: strict offers Table, GFM adds HTML table and Column alignment, MyST all six); the mode filtering of the palette in general belongs to the palette-slash scope.
- Method: test/page/modules/slashMenu.test.ts (P11: the table cell palette lists only the actions allowed in a cell; cell scope row).
- Method: test/page/modules/markdownTable.test.ts (T24: the table inserted by the palette parses back with its header and empty rows).
- Method: test/page/runtimeEditPalette.test.ts (T24: one click on a grid cell inserts the table as one undo step and keeps the editor open).
- Method: test/page/modules/sampleInsertion.test.ts (middle of a paragraph, a selection kept).
- Criteria: The inserted text, the edit start and end with the expected blank lines, the selection range, an undefined edit for every refused size, and the scopes of the action. The grid popover is specified by the palette-slash scope.

### Related requirements
- SwRS-MDOKFSTUDIO-TABLE-016: Column alignment, offered in the same modes.
- SwRS-MDOKFSTUDIO-TABLE-017: Table with caption, offered in MyST mode.
- SwRS-MDOKFSTUDIO-TABLE-018: HTML table, offered in GFM and MyST modes.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TABLE-008](../../strs/tables/StRS-MDOKFSTUDIO-TABLE-008.md): A writer inserts and shapes a table from the palette
<!-- okf:links:end -->
