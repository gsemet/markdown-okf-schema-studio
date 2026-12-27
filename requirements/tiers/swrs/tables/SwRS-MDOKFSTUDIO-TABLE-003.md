---
type: SwRS
id: SwRS-MDOKFSTUDIO-TABLE-003
uuid: 3ee63d37-94e1-41e0-a234-0b04fa281277
title: "A pipe table cell editor wraps its text in the block editor font"
description: "When a writer opens a cell editor in a pipe table, Markdown OKF Studio
  SHALL show its text box in the block editor font, wrapped and fitted to the cell,
  with Done and Cancel buttons under it inside the cell."
project: markdown-okf-schema-studio
scope: tables
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TABLE-001
depends_on: []
scenarios:
- id: S1
  title: Cell editor next to a block editor
- id: S2
  title: Long text wraps and the cell grows
- id: S3
  title: Unbreakable text
- id: S4
  title: Window resize
- id: S5
  title: No editor open
- id: S6
  title: Buttons in the cell
- id: S7
  title: Minimum cell width in edit mode
- id: S8
  title: Pane narrower than the cell minimum
- id: S9
  title: Wide table
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/styles/tableEditStyles.ts
- src/page/features/tableCellEditor.ts
- src/page/modules/cellEditorRoom.ts
tested_in_files:
- test/core/preview/previewStyles.test.ts
- test/integration/tableEmptyColumn.test.ts
- test/page/runtimeTableCellEditor.test.ts
- test/page/runtimeTableCellRoom.test.ts
- test/visual/capture_cell_editor_checks.py
- test/visual/capture_table_cell_room.py
- test/visual/tableCellRoomScenarios.ts
- test/walks/tableCellLayout.test.ts
default_owner_email: gaetan@xeberon.net
---

## A pipe table cell editor wraps its text in the block editor font

### Normative behavior

When a writer opens a cell editor in a pipe table, Markdown OKF Studio SHALL show its text box in the block editor font, wrapped and fitted to the cell, with Done and Cancel buttons under it inside the cell.

### Scenario S1 (nominal): Cell editor next to a block editor
| Pane width | Outcome |
| --- | --- |
| 900 px: a cell editor and, in another session, a block editor open in the same theme | the computed font family, font size and line height of each text box are equal |
| 460 px: the same cell editor | the three values are unchanged |

### Scenario S2 (nominal): Long text wraps and the cell grows
- GIVEN a long cell text in a table of three columns, at 900 px and at 460 px
- WHEN the cell editor is open
- THEN the text wraps inside the cell, the text box shows no scrollbar and is as tall as its text, and every column keeps the width it had before the editor opened, except that the column of the edited cell grows to 300 px when it was narrower, or to the room of a narrower pane
- AND the row takes the height of its tallest cell, the edited one holding the text box with the buttons under it: a row shown on one line before grows taller, and a row whose edited column grows wider can get shorter, as the text takes fewer lines

### Scenario S3 (boundary): Unbreakable text
- GIVEN a cell text with no space, longer than the cell
- WHEN the cell editor is open
- THEN the text wraps at any character (overflow-wrap anywhere) instead of widening the column

### Scenario S4 (nominal): Window resize
- GIVEN a cell editor open with a long text
- WHEN the preview width changes
- THEN the text box height is recomputed from its scroll height
- AND the room of the edited cell is measured again from the new width of the table's column

### Scenario S5 (boundary): No editor open
- GIVEN no cell editor open
- WHEN the preview is resized
- THEN no text box is touched

### Scenario S6 (nominal): Buttons in the cell
- GIVEN a cell editor open in a 900 px pane
- WHEN the cell is inspected
- THEN a Done button (accessible name "Done editing") and a Cancel button (accessible name "Cancel editing and restore the original text") are inside the cell, below the text box

### Scenario S7 (nominal): Minimum cell width in edit mode
- GIVEN a table with a column added without a title (an empty header and empty cells), in edit mode
- WHEN no cell editor is open
- THEN every header and body cell is at least 8em wide, so the empty column can be clicked
- WHEN a cell editor opens in that column
- THEN the edited cell is at least 300 px wide, or the room of the table's box in a narrower pane (never under 8em), its editor and buttons are fully inside it, and the table scrolls horizontally instead of clipping the cell
- AND outside edit mode (reading view) no table cell has a minimum width

### Scenario S8 (boundary): Pane narrower than the cell minimum
- GIVEN a pane 280 px wide and a table with row handles, in edit mode
- WHEN the cell editor opens in the first column
- THEN the edited cell, its text box and the Done and Cancel buttons are fully inside the table's scroll box and inside the viewport, and the cell is at least 8em wide
- AND the room is the width of the table's column, less the row-handle shift, 16 px on each side (the margin of the sideways reveal) and the padding and borders of the cell; a pane that leaves 300 px or more keeps the 300 px minimum

### Scenario S9 (boundary): Wide table
- GIVEN a sixteen-column table wider than the pane and its far-right cell open
- WHEN the cell is inspected
- THEN the buttons wrap within their column and do not widen it

### Verification notes
- Method: visual check check_cell_editor_chrome in test/visual/capture_cell_editor_checks.py, run on scenarios table-editing/v02 to v05 (900 and 460 px, light and dark): font equality, wrapping, column widths; scenarios table-editing/v01 (sixteen columns) and v02 to v05 (buttons).
- Method: test/core/preview/previewStyles.test.ts (the shared textarea rule with contain: inline-size in src/core/preview/styles/tableEditStyles.ts).
- Method: test/page/runtimeTableCellEditor.test.ts ("the table cell field is re-fitted when the preview is resized" for the window resize; "the table cell editor has Done and Cancel but no status hint" for the buttons).
- Method: test/core/preview/previewStyles.test.ts ("in edit mode table cells keep a minimum width and the edited cell is wider": the 8em and 300 px rules are scoped to edit mode); visual check check_cell_editor_chrome asserts the edited cell is at least min(300 px, room) wide and the other columns keep their width.
- Method: test/page/runtimeTableCellRoom.test.ts (the room property written on the edited cell: a 200 px column, the row-handle shift, a wide column, Tab to the next cell, a window resize, Escape and Done); visual scenario table-editing/v29-cell-editor-clamped-light-280 (check_cell_clamped_to_pane in test/visual/capture_table_cell_room.py: the cell, text box and both buttons inside the table's box and the viewport, the cell at least 8em and under 300 px).
- Method: real-window test test/integration/tableEmptyColumn.test.ts (cream preview theme on a dark VS Code theme): a column is added with the toolbar Col +, saved with Done, its empty header is opened; the empty column cells are measured at least 8em wide, the edited cell at least 300 px wide and the editor inside it (it fails on the old CSS: the column was 23 px wide).
- Method: test/walks/tableCellLayout.test.ts (Chromium, 900 and 460 px: a long text in a link title and a long link address without a space, neither shown by the reading view, wrap in the open cell; the row grows, the field has no scrollbar and the other columns keep their width; at 460 px, a long text shown in a column as narrow as it can be: the column grows, the field and the buttons are in the cell and the row gets shorter).
- Criteria: The computed font family, size and line height of the cell text box equal those of the block editor rule; the style comes from the shared textarea rule. The visual check fails when the selected cell is more than 1 px wider or narrower than before the editor opened (a cell that was narrower than min(300 px, room) must be min(300 px, room) wide, an exception to the 1 px rule), or when a cell that did not grow wider is shorter than before. The wrapping rule (pre-wrap, overflow-wrap anywhere, overflow hidden, height from scrollHeight) is read from the style and the field's resize function; the walk in tableCellLayout.test.ts asserts the absence of a scrollbar and the unbreakable-text boundary. The resizeTextarea hook of the active edit is called by the layout stabiliser and sets the height; with no editor open, test/page/runtimeTableCellRoom.test.ts asserts that a resize leaves the closed editor's text box and every cell alone. Both buttons are descendants of the cell editor region and below the text box. Wide tables themselves are specified in layout-width.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TABLE-001](../../strs/tables/StRS-MDOKFSTUDIO-TABLE-001.md): A writer edits a table cell in place and never loses the text
<!-- okf:links:end -->
