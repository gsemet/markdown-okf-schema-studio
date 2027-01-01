---
type: SwRS
id: SwRS-MDOKFSTUDIO-TABLE-018
uuid: af94e509-3c3c-445d-885a-6189b6ab1833
title: "HTML table converts a pipe table or inserts an HTML table"
description: "When a writer runs HTML table, Markdown OKF Studio SHALL replace the
  pipe table at the caret with an HTML table, or insert a new HTML table after the block that holds the caret when the caret is outside a pipe table."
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
  title: Caret on header, delimiter or last row
- id: S2
  title: Escaped text
- id: S3
  title: Alignment, empty cells and unicode
- id: S4
  title: No body rows
- id: S5
  title: Caret in a paragraph
- id: S6
  title: Caret in a list-table or an HTML table
- id: S7
  title: A row with text after its closing pipe
- id: S8
  title: No table tools
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/markdownTable.ts
- src/page/modules/tableEditActions.ts
tested_in_files:
- test/page/modules/editActions.test.ts
- test/page/modules/markdownTable.test.ts
- test/page/modules/sampleInsertion.test.ts
- test/page/modules/tableInsertAfterTable.test.ts
- test/page/modules/tableRowTailActions.test.ts
default_owner_email: gaetan@xeberon.net
---

## HTML table converts a pipe table or inserts an HTML table

### Normative behavior

When a writer runs HTML table, Markdown OKF Studio SHALL replace the pipe table at the caret with an HTML table, or insert a new HTML table after the block that holds the caret when the caret is outside a pipe table.

### Scenario S1 (nominal): Caret on header, delimiter or last row
- GIVEN the caret in the header, in the delimiter row and in the last row of a pipe table, in turn, or in a table that follows text
- WHEN HTML table is run
- THEN the whole pipe table is replaced each time

### Scenario S2 (boundary): Escaped text
- GIVEN cells containing &, < and >, and an escaped pipe
- WHEN the table is converted
- THEN &, < and > are escaped as entities, the escaped pipe becomes a pipe, and other text is kept as typed

### Scenario S3 (nominal): Alignment, empty cells and unicode
- GIVEN a table with :---, :---: and ---: columns, an empty cell and non-ASCII text
- WHEN it is written as HTML
- THEN the cells carry align left, center and right, the empty cell is an empty element and the text is unchanged

### Scenario S4 (boundary): No body rows
- GIVEN a header and its delimiter row only
- WHEN it is written as HTML
- THEN the result has thead only and no tbody, and no align attribute for a column without colons

### Scenario S5 (nominal): Caret in a paragraph
- GIVEN the caret in a paragraph
- WHEN HTML table is run
- THEN a table element with a header of Column 1 and Column 2 and one empty body row is inserted on its own lines after the paragraph, which stays whole, with Column 1 selected

### Scenario S6 (boundary): Caret in a list-table or an HTML table
- GIVEN the caret inside a {list-table} or an HTML table
- WHEN HTML table is run
- THEN the new table is inserted on its own lines after the last line of that table, which stays whole

### Scenario S7 (refusal): A row with text after its closing pipe
- GIVEN the caret in a pipe table with a token after the closing pipe of a row, such as "| alpha | 1 | ^row-a"
- WHEN HTML table is run
- THEN no edit is produced: the table is not converted and no new table is inserted, because the text would be lost

### Scenario S8 (boundary): No table tools
- GIVEN the page without table tools
- WHEN HTML table is run
- THEN the same new table is inserted

### Verification notes
- Method: test/page/modules/editActions.test.ts (T25: htmlTable converts the pipe table under the caret, text escaped, alignment kept; T25: htmlTable finds the table from its header, delimiter or last row, and from a table after text; T25: htmlTable outside a pipe table inserts a new 2 x 2 table set apart by blank lines; the list-table and HTML table rows are in test/page/modules/tableInsertAfterTable.test.ts; the no table tools row is T25: htmlTable without table tools still inserts a new table and never throws).
- Method: test/page/modules/markdownTable.test.ts (T25: toHtmlTable writes thead and tbody with escaped text and alignment attributes; T25: toHtmlTable omits tbody without rows and alignment attributes without colons; T25: toHtmlTable keeps a model's unicode and empty cells).
- Method: test/page/modules/tableRowTailActions.test.ts (HTML table gives no edit on a pipe table whose row has a tail).
- Method: test/page/modules/sampleInsertion.test.ts (the HTML table with the caret in the middle of a paragraph, and with a selection).
- Details: the indentation of the converted or wrapped table is kept, so a table inside a list item stays inside it (test/page/modules/sampleInsertion.test.ts).
- Details: the converted table ends where the preview ends it (SwRS-MDOKFSTUDIO-TABLE-022), and a blank line keeps the HTML table apart from a line written directly under it, so that line renders as before. A body row with fewer cells than the header, such as a line of text directly under the table, is converted with empty cells, as the preview shows it. A table indented in a definition is converted whole.
- Criteria: The replaced range, the exact HTML text for each case, and the inserted text with the selection of Column 1. The button itself belongs to the palette-slash scope.

### Related requirements
- SwRS-MDOKFSTUDIO-TABLE-015: the palette modes in which HTML table is offered (GFM and MyST modes).

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TABLE-008](../../strs/tables/StRS-MDOKFSTUDIO-TABLE-008.md): A writer inserts and shapes a table from the palette
<!-- okf:links:end -->
