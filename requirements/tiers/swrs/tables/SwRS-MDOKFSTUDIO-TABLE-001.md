---
type: SwRS
id: SwRS-MDOKFSTUDIO-TABLE-001
uuid: b5c9a484-7ed7-4aa6-83d5-80215338d6d6
title: "A click on a pipe table cell opens a cell editor in place"
description: "When edit mode is on and a writer clicks a cell of a pipe table, Markdown
  OKF Studio SHALL open an editor for the raw Markdown of that cell in place, or open
  the whole block in the raw Markdown editor when the block is not an editable pipe
  table."
project: markdown-okf-schema-studio
scope: tables
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TABLE-001
- StRS-MDOKFSTUDIO-TABLE-004
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-005
scenarios:
- id: S1
  title: Click on a body cell
- id: S2
  title: Edit mode off
- id: S3
  title: Loading status until the host sends the table source
- id: S4
  title: The clicked cell is selected and its rendered content keeps its width
- id: S5
  title: The text box holds the raw Markdown of the clicked cell
- id: S6
  title: A click opens the cell with the focus in the text box and the caret at
    the end
- id: S7
  title: The cell editor region shows no status hint
- id: S8
  title: Only a well-formed pipe table opens a cell editor
- id: S9
  title: A block that is no editable pipe table opens in the raw Markdown editor
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/blockEditor.ts
- src/page/features/blockSourceEditor.ts
- src/page/features/editMode.ts
- src/page/features/tableCellEditor.ts
- src/page/modules/markdownTable.ts
tested_in_files:
- test/core/preview/previewStyles.test.ts
- test/integration/realInput/tableRowTokens.ts
- test/integration/realInput/tableShortDelimiter.ts
- test/integration/tableMoves.ts
- test/page/fmtableReqTable.requirements.test.ts
- test/page/modules/markdownTable.test.ts
- test/page/runtimeTableCellEditor.test.ts
- test/page/runtimeTableCellSession.test.ts
- test/page/runtimeTableRowTail.test.ts
default_owner_email: gaetan@xeberon.net
---

## A click on a pipe table cell opens a cell editor in place

### Normative behavior

When edit mode is on and a writer clicks a cell of a pipe table, Markdown OKF Studio SHALL open an editor for the raw Markdown of that cell in place, or open the whole block in the raw Markdown editor when the block is not an editable pipe table.

### Scenario S1 (nominal): Click on a body cell
- GIVEN edit mode on and a rendered pipe table with a header row and two body rows
- WHEN the writer clicks the second cell of the first body row
- THEN a region named "Markdown table cell editor" is placed inside that cell and the page posts one previewEditOpen request with the line and end line of the table block

### Scenario S2 (refusal): Edit mode off
- GIVEN edit mode off and a rendered pipe table
- WHEN the reader clicks a cell
- THEN no cell editor opens and no previewEditOpen is posted

### Scenario S3 (nominal): Loading status until the host sends the table source
- GIVEN a cell editor opened by a click and no previewEditSource answer yet
- WHEN the cell editor region is read
- THEN its only content is a status paragraph reading "Loading Markdown table source…", with no text box yet
- WHEN the page receives the answer with the table text
- THEN the status is replaced by the text box and the table bar, and the status now shows the position of the cell

### Scenario S4 (nominal): The clicked cell is selected and its rendered content keeps its width
- GIVEN a cell editor open in a 900 px pane
- WHEN the page is inspected
- THEN the cell carries the attribute data-sphinx-preview-table-cell-selected and an outline, and its rendered content is wrapped in an aria-hidden element of height 0 that is invisible but still takes its width, so the column widths do not change
- WHEN the editor of that cell is closed by Escape
- THEN the selected mark is removed and the rendered content is back in the cell

### Scenario S5 (nominal): The text box holds the raw Markdown of the clicked cell
- GIVEN the table "| a | **y** |" over a delimiter row and a body row "| c | d |"
- WHEN the writer clicks the header cell "**y**" and, in another session, the body cell "d"
- THEN the text box holds "**y**" (not the rendered bold text) for the header cell, which is the first model row, and "d" for the body cell, because the delimiter row is skipped when the rendered row is mapped to the model
- GIVEN a cell written "|   padded   |"
- WHEN the cell is opened
- THEN the text box holds "padded": only the text between the delimiting pipes, trimmed

### Scenario S6 (nominal): A click opens the cell with the focus in the text box and the caret at the end
- GIVEN a cell containing "alpha"
- WHEN the writer clicks the cell
- THEN the text box has the focus and the caret sits after the last character
- GIVEN an empty cell
- WHEN the writer clicks it
- THEN the text box has the focus with the caret at position 0, which is also its end

### Scenario S7 (nominal): The cell editor region shows no status hint
- GIVEN a cell editor open
- WHEN the cell editor region and the table bar are read
- THEN the region holds the text box and the buttons only, and the status paragraph is inside the table bar
- GIVEN the editor moved to another cell
- WHEN the regions are read again
- THEN the region still holds no status and the bar status shows the new position

### Scenario S8 (boundary): Only a well-formed pipe table opens a cell editor
A table is editable when it has a header row, a delimiter row whose cells are at least one dash with optional colons (the delimiter rule is /^:?-+:?$/ on each delimiter cell with spaces removed; when a delimiter cell has fewer than three dashes, the delimiter line holds a pipe), the same number of cells in the header and in the delimiter row, and in every body row at least as many cells as the header. The text of a body row after the closing pipe of the header's last column is the row tail (see SwRS-MDOKFSTUDIO-TABLE-014): the preview ignores it and the editor keeps it verbatim.

| Input | Outcome |
| --- | --- |
| "\| a \| b \|\n\|---\|---\|\n\| c \| d \|" | parses into rows of two cells and opens a cell editor |
| the same with colons (":---", "---:", ":---:") | parses into rows of two cells and opens a cell editor |
| a table with no outer pipes | parses into rows of two cells and opens a cell editor |
| a single line | parse returns no table, no cell editor is built |
| "\| a \| b \|\n\| :-- \| --: \|\n\| c \| d \|" | parses into rows of two cells and opens a cell editor, the delimiter row is left as written by a cell edit |
| "\| a \| b \|\n\|-\|-\|\n\| c \| d \|" | parses into rows of two cells and opens a cell editor |
| a line over a "--" line with no pipe (a setext heading) | parse returns no table, no cell editor is built |
| a header or a delimiter row with an extra cell | parse returns no table, no cell editor is built |
| a body row with fewer cells than the header | parse returns no table, no cell editor is built |
| a body row with text after the closing pipe of its last column, such as "\| a \| 1 \| ^row-a" | parses into rows of the header's cells; the text after the closing pipe is kept as the row tail and a cell editor opens; saving keeps the tail verbatim at the end of its line |

### Scenario S9 (refusal): A block that is no editable pipe table opens in the raw Markdown editor
| Input | Outcome |
| --- | --- |
| a cell of a rendered MyST list-table that is not plain (see SwRS-MDOKFSTUDIO-TABLE-010), a raw HTML table or a table inside a {table} directive, in edit mode, after the host sends the block source | the cell shows its rendered content again, the region is renamed "Raw Markdown editor" and a text box labelled "Raw Markdown block" holds the whole block source and the region leaves the cell and sits after the table, which is hidden while its source is edited, so the editor stays in view |
| a pipe table whose rendered row has more cells than the parsed header, a cell beyond the parsed width clicked | the same fallback applies |

### Verification notes
- Method: test/page/runtimeTableCellEditor.test.ts (click and one previewEditOpen, selected mark and hidden-content wrapper, raw Markdown of the header and body cells via "table editing switches cells without losing changes and finalizes before leaving the table" and "table cell editing exposes row and column operations and saves the edited table", opening caret via "arrow keys move the table cell editor cell to cell in every direction", no status hint via "the table cell editor has Done and Cancel but no status hint").
- Method: test/page/fmtableReqTable.requirements.test.ts (loading status and its replacement; fallback to the raw Markdown editor for a source that is no pipe table or has no cell at the clicked position).
- Method: test/core/preview/previewStyles.test.ts (hidden content that keeps its width, and the 2 px focus-border outline of the selected cell in edit mode).
- Method: test/page/runtimeTableCellSession.test.ts (with edit mode off a click on a table cell opens no cell editor; a click opens a table cell with the focus in the field and the caret after its last character, an empty cell included; the cell field holds the trimmed Markdown of the clicked cell; only the cell that holds the editor is marked and hides its content).
- Method: test/page/modules/markdownTable.test.ts (well-formed and malformed tables, "non-table blocks and malformed separator rows cannot be edited as pipe tables"; parse and splitRow for the trimmed text; short delimiter cells: "a delimiter row of one or two dashes, with or without colons, is an editable pipe table", "a cell edit in a short-delimiter table leaves the delimiter row as written, LF and CRLF", "a new column in a short-delimiter table gets a three-dash cell and keeps the others verbatim", "a heading over a dash line with no pipe is no table, a piped block still needs a valid delimiter").
- Method: test/page/fmtableReqTable.requirements.test.ts also "a table with a two-dash delimiter opens the cell editor, not the raw Markdown editor".
- Method: test/integration/realInput/tableShortDelimiter.ts (scenario table-short-delimiter: click on a cell of a ":--" and "--:" table opens the cell editor and the table bar, a typed edit keeps the delimiter row).
- Method: visual scenarios table-editing/v02 to v05 (click, selected cell, caret at the end in step open; v05 only repeats the assertions of v02 to v04) and table-editing/v01 to v05 (no status hint).
- Method: test/page/runtimeTableRowTail.test.ts (a click on a cell of a table whose row has a token after its closing pipe opens the cell editor, not the raw Markdown editor) and test/page/modules/markdownTable.test.ts (the row tail: parse, byte-identical serialization, CRLF, a cell edit that keeps it, a header with an extra cell refused).
- Criteria: The region exists in the cell with the label "Markdown table cell editor" and exactly one previewEditOpen is posted for the click. The wrapper element carries data-sphinx-table-cell-content and aria-hidden, and the style makes it display block, height 0 and visibility hidden. The text box value equals the model cell, with rendered row 0 mapped to model row 0 and rendered row n to model row n+1. document.activeElement is the text box and selectionStart equals selectionEnd equals the text length. No element with the status attribute is a descendant of the cell editor region once the text box is rendered. parse returns a model for the well-formed inputs and undefined for the malformed ones. After the fallback answer the cell has no selected mark and the region holds a text box with the label "Raw Markdown block". The edit-mode-off refusal and the caret boundary of an empty cell are asserted in test/page/runtimeTableCellSession.test.ts.

### Related requirements
- SwRS-MDOKFSTUDIO-EDIT-005: a click in the frontmatter properties table never opens a block editor.
- SwRS-MDOKFSTUDIO-TABLE-021: a table inside a quote, a GitHub alert or a MyST admonition opens the same cell editor, its container prefix kept.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TABLE-001](../../strs/tables/StRS-MDOKFSTUDIO-TABLE-001.md): A writer edits a table cell in place and never loses the text
  - [StRS-MDOKFSTUDIO-TABLE-004](../../strs/tables/StRS-MDOKFSTUDIO-TABLE-004.md): A writer sees and edits table rows and columns from a table bar
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-005](../editing/SwRS-MDOKFSTUDIO-EDIT-005.md): A click or Enter on a mapped block opens its editor
<!-- okf:links:end -->
