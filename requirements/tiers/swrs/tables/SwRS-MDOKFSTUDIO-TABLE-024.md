---
type: SwRS
id: SwRS-MDOKFSTUDIO-TABLE-024
uuid: 609ced12-d233-4571-b3a8-8981f3c3272e
title: "Tab in the last cell of a pipe table adds a row"
description: "When a writer presses Tab in the last cell of the last row of a pipe
  table, Markdown OKF Studio SHALL save the table with an extra empty row at the end
  and open the editor in the first cell of the new row."
project: markdown-okf-schema-studio
scope: tables
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TABLE-003
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-013
relates_to:
- SwRS-MDOKFSTUDIO-TABLE-030
scenarios:
- id: S1
  title: Tab in the last cell adds a row
- id: S3
  title: Final save cannot be posted
- id: S4
  title: A table inside a quote or an admonition
annotation_exemption: false
exemption_reason:
derived_by: []
supersedes: []
implemented_in_files:
- src/page/features/tableCellEditor.ts
- src/page/modules/tableTabRow.ts
tested_in_files:
- test/integration/realInput/tableInContainer.ts
- test/integration/realInput/tableTabRow.ts
- test/page/runtimeTableCellEditor.test.ts
- test/page/runtimeTableCellTabRow.test.ts
- test/page/runtimeTableInContainer.test.ts
default_owner_email: gaetan@xeberon.net
---

## Tab in the last cell of a pipe table adds a row

### Normative behavior

When a writer presses Tab in the last cell of the last row of a pipe table, Markdown OKF Studio SHALL save the table with an extra empty row at the end and open the editor in the first cell of the new row.

### Scenario S1 (nominal): Tab in the last cell adds a row

- GIVEN the editor in the last cell of a table with two body rows, with text typed in it
- WHEN the writer presses Tab
- THEN a final previewEditSave with an extra empty row at the end and the typed text is posted, and after the re-render the editor opens in the first cell of the new row, which remembers that Tab added its row for that session only (see SwRS-MDOKFSTUDIO-TABLE-007)

### Scenario S3 (refusal): Final save cannot be posted

- GIVEN a final save that cannot be posted
- WHEN the writer presses Tab in the last cell
- THEN the pending navigation is cleared

### Scenario S4 (boundary): A table inside a quote or an admonition

| Input | Outcome |
| --- | --- |
| Tab in the last cell of a pipe table inside a blockquote, a GFM alert or a MyST admonition | The row is added with the container prefix and, once the page renders the saved text, the editor reopens in the same table, found by its rank among the tables of the container, not in the first one (see SwRS-MDOKFSTUDIO-TABLE-021) |

### Verification notes

- Method: test/page/runtimeTableCellEditor.test.ts (Tab in the last cell adds a row).
- Method: real-window scenario scenarioTableTab (id table-editing/r05-tab-adds-row) in test/integration/realInput/editorWidgets.ts (Tab along a row, Tab in the last cell, the first cell of the new row shows the text typed after Tab).
- Method: test/page/runtimeTableCellTabRow.test.ts (a save that cannot be posted forgets where to reopen the editor) and test/page/runtimeTableInContainer.test.ts (a table in a quote, a GFM alert or a MyST admonition).
- Criteria: One extra row in editedText and the editor reopened in column 0 of the new row.

### Related requirements

- SwRS-MDOKFSTUDIO-TABLE-023: Tab and the arrow keys move between cells.
- SwRS-MDOKFSTUDIO-TABLE-007: Escape or Cancel in a row that Tab added, while it is still empty, removes it.
- SwRS-MDOKFSTUDIO-TABLE-021: a table inside a quote or an admonition.
- SwRS-MDOKFSTUDIO-TABLE-030: the hint shown in the last cell

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TABLE-003](../../strs/tables/StRS-MDOKFSTUDIO-TABLE-003.md): A writer moves through table cells and edits them with the keyboard
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-013](../editing/SwRS-MDOKFSTUDIO-EDIT-013.md): A source edit made for the preview is one undo step and renders once
- Relates to:
  - [SwRS-MDOKFSTUDIO-TABLE-030](SwRS-MDOKFSTUDIO-TABLE-030.md): The last cell of a pipe table shows the Tab new row hint
<!-- okf:links:end -->
