---
type: SwRS
id: SwRS-MDOKFSTUDIO-TABLE-017
uuid: 10d24a86-cfdc-4d8f-a0e7-d92489a80673
title: "Table with caption wraps a pipe table in a table directive"
description: "When a writer runs Table with caption, Markdown OKF Studio SHALL wrap
  the pipe table at the caret in a table directive with a caption, or insert a new
  captioned pipe table when the caret is outside a pipe table, and select the word
  Caption."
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
  title: Wrap the pipe table at the caret
- id: S2
  title: Already captioned
- id: S3
  title: Caret in a paragraph
- id: S4
  title: Caret in another table form
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/modules/editActionHelpers.ts
- src/page/modules/tableEditActions.ts
tested_in_files:
- test/page/modules/editActions.test.ts
- test/page/modules/sampleInsertion.test.ts
- test/page/modules/tableInsertAfterTable.test.ts
default_owner_email: gaetan@xeberon.net
---

## Table with caption wraps a pipe table in a table directive

### Normative behavior

When a writer runs Table with caption, Markdown OKF Studio SHALL wrap the pipe table at the caret in a table directive with a caption, or insert a new captioned pipe table when the caret is outside a pipe table, and select the word Caption.

### Scenario S1 (nominal): Wrap the pipe table at the caret
- GIVEN the caret in a pipe table
- WHEN Table with caption is run
- THEN the table is enclosed between :::{table} Caption and a closing fence and the word Caption is selected

### Scenario S2 (refusal): Already captioned
- GIVEN the caret in a pipe table already inside a {table} directive
- WHEN the action is run
- THEN no edit is produced

### Scenario S3 (nominal): Caret in a paragraph
- GIVEN the caret in a paragraph
- WHEN Table with caption is run
- THEN a :::{table} Caption directive holding a two-column table with one empty row is inserted on its own lines, after the paragraph, which stays whole, with the word Caption selected

### Scenario S4 (boundary): Caret in another table form
- GIVEN the caret in a {list-table} or an HTML table
- WHEN the action is run
- THEN a new captioned table is inserted on its own lines after the last line of that table, which stays whole

### Verification notes
- Method: test/page/modules/editActions.test.ts (T30: tableCaption wraps the pipe table at the caret, or inserts a new one; wrap and paragraph scenarios; the list-table and HTML table rows are in test/page/modules/tableInsertAfterTable.test.ts; the "Already captioned" refusal is asserted by the same T30 test; the mode rule is checked by the test that ref, doc, cite, dropdown, tableCaption and roleKbd are myst-only without shortcut).
- Method: test/page/modules/sampleInsertion.test.ts (the captioned table with the caret in the middle of a paragraph, and with a selection).
- Details: the indentation of the converted or wrapped table is kept, so a table inside a list item stays inside it (test/page/modules/sampleInsertion.test.ts).
- Details: the wrapped table ends where the preview ends it (SwRS-MDOKFSTUDIO-TABLE-022), and a `:::` fence around it is lengthened in the same edit, so the captioned table stays inside its directive. A body row with fewer cells than the header, such as a line of text directly under the table, is a row of it. A table indented in a definition is wrapped whole.
- Criteria: The wrapped or inserted text and the selection of the word Caption.

### Related requirements
- SwRS-MDOKFSTUDIO-TABLE-015: the palette modes in which Table with caption is offered (MyST mode).

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TABLE-008](../../strs/tables/StRS-MDOKFSTUDIO-TABLE-008.md): A writer inserts and shapes a table from the palette
<!-- okf:links:end -->
