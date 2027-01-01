---
type: SwRS
id: SwRS-MDOKFSTUDIO-TABLE-016
uuid: f5c54cc5-7adc-4777-9af4-178b6520027e
title: "Column alignment sets the colons of a pipe table column"
description: "When a writer runs Column alignment with left, center or right in a
  pipe table, Markdown OKF Studio SHALL rewrite only the delimiter cell of the caret
  column with a colon on the matching side, keeping at least three dashes."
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
  title: Centre a column
- id: S2
  title: Same alignment
- id: S3
  title: Width of the delimiter cell and replacing an alignment
- id: S4
  title: Caret in any row, with or without edge pipes
- id: S5
  title: Outside a pipe table or without a valid choice
- id: S6
  title: "Caret in the text after a row's closing pipe"
- id: S7
  title: The menu of Left, Center and Right
- id: S8
  title: Strict mode
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/palette/paletteActions.ts
- src/page/modules/tableEditActions.ts
tested_in_files:
- test/integration/realInput/tableInsertSlash.ts
- test/page/modules/editActions.test.ts
- test/page/modules/editPalette.test.ts
- test/page/modules/markdownTable.test.ts
- test/page/modules/sampleInsertion.test.ts
- test/page/modules/tableRowTailActions.test.ts
default_owner_email: gaetan@xeberon.net
---

## Column alignment sets the colons of a pipe table column

### Normative behavior

When a writer runs Column alignment with left, center or right in a pipe table, Markdown OKF Studio SHALL rewrite only the delimiter cell of the caret column with a colon on the matching side, keeping at least three dashes.

### Scenario S1 (nominal): Centre a column
- GIVEN the caret in the second column of a pipe table whose delimiter cell is ---
- WHEN Column alignment center is run
- THEN only the second delimiter cell changes to :---: and the other lines are unchanged

### Scenario S2 (boundary): Same alignment
- GIVEN a column already aligned left
- WHEN left is run again
- THEN no edit is produced

### Scenario S3 (boundary): Width of the delimiter cell and replacing an alignment
| Delimiter cell and choice | Outcome |
| --- | --- |
| a longer cell "\|----------\|", left | "\|:---------\|" (a dash is given up, never below three dashes) |
| a padded cell of exactly three dashes "\| ---      \|", left | "\| :---     \|" (a trailing space is given up, keeping at least one) |
| a column aligned right, left | the marker becomes :--- with no leftover colon |
| a short cell ":--", right | "---:" (the cell grows to three dashes) |

### Scenario S4 (nominal): Caret in any row, with or without edge pipes
- GIVEN the caret in a body cell, and in another run in the delimiter row
- WHEN Column alignment is run
- THEN the column of the caret is aligned
- GIVEN a table written "a | b", the caret in the second column and right run
- WHEN Column alignment is run
- THEN the second delimiter cell becomes ---:

### Scenario S5 (refusal): Outside a pipe table or without a valid choice
| Input | Outcome |
| --- | --- |
| the caret in a paragraph | no edit is produced |
| the caret in a table and the choice "justify" | no edit is produced |
| the caret in a table and no choice | no edit is produced |

### Scenario S6 (boundary): Caret in the text after a row's closing pipe
- GIVEN the caret in the tail of a row, the text after the closing pipe of its last column (see SwRS-MDOKFSTUDIO-TABLE-014)
- WHEN a column alignment is chosen
- THEN no edit is produced: no column is under the caret

### Scenario S7 (nominal): The menu of Left, Center and Right
- GIVEN the caret in a pipe table
- WHEN the writer presses Column alignment and chooses Center
- THEN the menu lists Left, Center and Right (option values left, center and right) and the delimiter cell of the caret's column is rewritten as in the "Centre a column" scenario

### Scenario S8 (boundary): Strict mode
- GIVEN the strict mode
- WHEN the buttons are listed
- THEN there is no Column alignment button

### Verification notes
- Method: test/page/modules/tableRowTailActions.test.ts (no edit with the caret in a tail, an edit in a cell of the same table).
- Method: test/page/modules/editActions.test.ts (T26: columnAlign rewrites only the delimiter cell of the caret's column; keeps the width of a padded column and replaces an existing alignment; works from a body row, outside pipes and in tables without edge pipes; its last assertions cover the unknown choice "justify" and the missing choice; the caret in a paragraph gives an undefined edit).
- Method: test/page/modules/editPalette.test.ts (T26: Column alignment lists left, center and right; a choice rewrites the delimiter cell; strict mode has no button).
- Method: test/page/modules/markdownTable.test.ts ("Column alignment on a short delimiter cell grows it to three dashes and changes only that line"; this file, not editActions.test.ts, which is at the 1 500-line limit).
- Criteria: The edit range is the delimiter cell and the text is the new marker; a longer delimiter cell keeps its dashes, minus the room taken by the colons, with at least three left; the delimiter line length is unchanged when a dash or a trailing space can give way; the changed delimiter cell index; an undefined edit for every refusal.
- Details: a table ends where the preview ends it, as in SwRS-MDOKFSTUDIO-TABLE-022: with the caret on a line past that end, no edit is produced. A table in a definition ends at a line indented less than the definition's content (2 columns past its `:` or `~`), whatever the indent of the table.

### Related requirements
- SwRS-MDOKFSTUDIO-TABLE-015: the palette modes in which Column alignment is offered.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TABLE-008](../../strs/tables/StRS-MDOKFSTUDIO-TABLE-008.md): A writer inserts and shapes a table from the palette
<!-- okf:links:end -->
