---
type: SwRS
id: SwRS-MDOKFSTUDIO-TABLE-030
uuid: f9cbc9e7-1470-4132-b6af-c9504c1bf4c1
title: "The last cell of a pipe table shows the Tab new row hint"
description: "While the cell editor is in the last cell of the last row of a pipe
  table, Markdown OKF Studio SHALL show the hint Tab: new row in its actions row,
  before the Done and Cancel buttons."
project: markdown-okf-schema-studio
scope: tables
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TABLE-003
relates_to:
- SwRS-MDOKFSTUDIO-TABLE-024
scenarios:
- id: S1
  title: The last cell shows the Tab hint
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/tableCellEditor.ts
- src/page/modules/tableTabRow.ts
tested_in_files:
- test/integration/realInput/tableTabRow.ts
- test/page/runtimeTableCellTabRow.test.ts
- test/visual/capture_table_tab_hint.py
- test/visual/tableTabHintScenarios.ts
default_owner_email: gaetan@xeberon.net
---

## The last cell of a pipe table shows the Tab new row hint

### Normative behavior

While the cell editor is in the last cell of the last row of a pipe table, Markdown OKF Studio SHALL show the hint Tab: new row in its actions row, before the Done and Cancel buttons.

### Scenario S1 (nominal): The last cell shows the Tab hint

- GIVEN a table with two body rows, the editor in its first body cell
- WHEN the writer clicks the last cell of the last row, then presses Shift+Tab
- THEN the editor of the last cell shows the text Tab: new row (marked `data-sphinx-preview-table-cell-hint`) in its actions row, its text box names the hint with `aria-describedby`; the editor of every other cell shows no hint and no `aria-describedby`; the hint follows the editor when it moves (Tab, Shift+Tab, an arrow key, a click) and, in a narrow pane, wraps without widening the cell beyond the room of SwRS-MDOKFSTUDIO-TABLE-003 or hiding Done and Cancel

### Verification notes

- Method: test/page/runtimeTableCellTabRow.test.ts (the Tab hint in the last cell only, none in the first cell or the last column of another row, `aria-describedby`, the hint after Tab into the last cell and gone after Shift+Tab out of it; createTabHint and isTabNewRowCell in src/page/modules/tableTabRow.ts).
- Method: visual scenarios table-editing/v30 and v31 (check_table_tab_hint in test/visual/capture_table_tab_hint.py: no hint in the first body cell; in the last cell the text, `aria-describedby`, and the hint, Done and Cancel inside the editor, the table's box and the viewport, light at 900 px and dark at 360 px).
- Method: test/integration/realInput/tableTabRow.ts (real-window scenario scenarioTableTabRow, id table-tab-row: the hint is visible after a click on the last cell).
- Criteria: The hint text, its mark and aria-describedby on the last cell only.

### Related requirements

- SwRS-MDOKFSTUDIO-TABLE-024: Tab in the last cell adds a row

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TABLE-003](../../strs/tables/StRS-MDOKFSTUDIO-TABLE-003.md): A writer moves through table cells and edits them with the keyboard
- Relates to:
  - [SwRS-MDOKFSTUDIO-TABLE-024](SwRS-MDOKFSTUDIO-TABLE-024.md): Tab in the last cell of a pipe table adds a row
<!-- okf:links:end -->
