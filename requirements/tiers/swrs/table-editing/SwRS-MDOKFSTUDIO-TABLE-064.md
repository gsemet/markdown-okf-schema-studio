---
type: SwRS
id: SwRS-MDOKFSTUDIO-TABLE-064
uuid: a03b917d-5031-4519-9a51-cc90c2029dad
title: The table bar rides down with a tall table and stays visible
description: When a cell editor is open and the table bar would lie under the
  sticky band or the preview controls, the extension SHALL keep the bar visible,
  by translating it down with a tall table to 4 px below the usable top and
  never past the end of the table, and by scrolling the page up by exactly the
  missing distance when the bar appears above the reading offset. The bar SHALL
  paint above the row and column handles, so that no handle takes a press meant
  for a button of the bar.
project: markdown-okf-schema-studio
scope: table-editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TABLE-008
depends_on: []
scenarios:
- id: S1
  title: Scrolled into a tall table
- id: S2
  title: Near the end of the table
- id: S3
  title: Size of the bar against the viewport
- id: S4
  title: Window resize while the editor is open
- id: S5
  title: Bar appearing above the reading offset
- id: S6
  title: No scroll into view
- id: S7
  title: Bar opening under the preview controls at the top of the page
- id: S8
  title: A later layout change hides the bar again
- id: S9
  title: A handle on a button of the bar
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/styles/tableEditStyles.ts
- src/page/features/blockEditor.ts
- src/page/features/editorChrome.ts
- src/page/features/tableCellEditor.ts
tested_in_files:
- test/build/test_table_bar_flow.py
- test/core/preview/previewStyles.test.ts
- test/integration/tableStructureReal.ts
- test/page/fmtableReqTable.requirements.test.ts
- test/page/runtimeTableCellEditor.test.ts
- test/visual/capture_support.py
- test/visual/capture_table_menu.py
default_owner_email: gaetan@xeberon.net
---

## The table bar rides down with a tall table and stays visible

### Normative behavior

When a cell editor is open and the table bar would lie under the sticky band or the preview controls, the extension SHALL keep the bar visible, by translating it down with a tall table to 4 px below the usable top and never past the end of the table, and by scrolling the page up by exactly the missing distance when the bar appears above the reading offset. The bar SHALL paint above the row and column handles, so that no handle takes a press meant for a button of the bar.

### Scenario S1 (nominal): Scrolled into a tall table
- GIVEN a table taller than the pane scrolled so that its top is under the sticky band
- WHEN the page scrolls
- THEN the bar is translated down to the usable top plus 4 px, the table text does not move, and the bar carries the stuck mark

### Scenario S2 (boundary): Near the end of the table
- GIVEN the table's bottom close to the usable top
- WHEN the page scrolls
- THEN the translation is limited so that the bar bottom does not pass the table bottom

### Scenario S3 (boundary): Size of the bar against the viewport
| Input | Outcome |
| --- | --- |
| A bar taller than 40 percent of the viewport and a table scrolled under the band | The bar stays in its place above the table: the shift stays 0 px and the stuck mark is not set |
| A bar at most 40 percent of the viewport and the same scroll | The bar rides down |

### Scenario S4 (nominal): Window resize while the editor is open
| Input | Outcome |
| --- | --- |
| A bar translated down and the window resized (the resize event fires) | The shift is recomputed for the new geometry |
| The editor closed, then the window scrolls or is resized | The scroll and resize listeners of the bar are gone and nothing is recomputed |

### Scenario S5 (nominal): Bar appearing above the reading offset
| Input | Outcome |
| --- | --- |
| The bar appears 30 px above the usable top with the page scrolled down | The page scrolls up by 30 px as a preview-owned scroll and the edit anchor is moved by the same delta |
| The page is scrolled to 10 px and the bar is 30 px above the usable top | The scroll is limited to 10 px |

### Scenario S6 (boundary): No scroll into view
| Input | Outcome |
| --- | --- |
| A bar at or below the usable top | No scroll is made |
| Only the empty part of the bar lies under the preview controls | No scroll is made |
| A bar above the usable top and a selected cell whose bottom plus the delta passes the viewport height | No scroll is made |

### Scenario S7 (boundary): Bar opening under the preview controls at the top of the page
| Input | Outcome |
| --- | --- |
| The bar opens with its top under the preview controls, its box reaching under them, and the page scrolled less than the missing distance (a table right under the first heading, page at its top) | The bar gives up the width from 4 px left of the controls to the right edge of its column (`--sphinx-preview-table-menu-inset`): its buttons wrap left of the controls and every one stays clickable |
| The same bar with the page scrolled enough to bring it below the controls | No inset: the scroll into view above reveals it |
| A bar that opens below the controls | No inset |
| A narrow pane where the inset would leave the bar under 200 px | No inset: the bar keeps the whole width |
| A bar that gets the inset | The inset is decided before the reveal, from the page as it is when the bar appears; the buttons then lie left of the controls and the page is not scrolled for them |

The inset is measured when the bar is filled, never on a scroll, so a scroll never reflows the page.

### Scenario S8 (nominal): A later layout change hides the bar again
| Input | Outcome |
| --- | --- |
| The bar is shown and its status wraps onto a new line, which moves the bar above the usable top, then the edit anchor is restored | The bar is revealed again by the missing distance |
| The bar size is unchanged and the writer has scrolled, then the edit anchor is restored | The writer's scroll is not undone |

### Scenario S9 (boundary): A handle on a button of the bar
| Input | Outcome |
| --- | --- |
| A row or column handle whose box lies on a button of the bar | The press on the button reaches the button: the bar is positioned in the flow (no offset) with a z-index above the handle layer, so the handle does not take it |

### Related requirements
- SwRS-MDOKFSTUDIO-TABLE-048: the table bar that this behaviour keeps visible.

### Verification notes
- Method: test/page/runtimeTableCellEditor.test.ts, unit tests CR 034: the table toolbar rides down with a tall table and leaves with the table (scenarios "Scrolled into a tall table", small bar of "Size of the bar against the viewport"), a toolbar that appears above the reading offset is scrolled into view by the exact delta ("Bar appearing above the reading offset"), a toolbar that is already visible causes no extra scroll, P8: a toolbar box is not revealed when only its empty part is under the preview controls and the toolbar is not revealed when that would push the selected cell out of the viewport ("No scroll into view"), and a later layout change that pushes the toolbar above the reading offset is revealed again ("A later layout change hides the bar again", the unchanged-size case is covered by the already-visible test).
- Method: test/page/runtimeTableCellEditor.test.ts, unit test a table bar that opens under the preview controls at the top of the page wraps left of them ("Bar opening under the preview controls at the top of the page": the inset value, and none when the page can scroll, the bar opens below the controls or the pane is narrow).
- Method: test/page/runtimeTableCellEditor.test.ts, unit test a bar that wraps left of the controls does not also scroll the page (five-row controls): the inset is set and the page keeps its offset (it fails when the reveal runs before the inset is decided).
- Method: test/integration/tableStructureReal.ts (real VS Code window: every structural button of the bar of a pipe table right under the first heading is clicked, Delete selected column included, which the four-row toolbar would otherwise cover).
- Method: test/page/fmtableReqTable.requirements.test.ts, unit tests a table bar taller than 40 percent of the viewport keeps its place above the table (tall bar and small bar of "Size of the bar against the viewport") and the table bar position follows a window resize and stops once the editor is closed ("Window resize while the editor is open").
- Method: test/core/preview/previewStyles.test.ts, unit test CR 168: the table toolbar paints above the row and column handle layer ("A handle on a button of the bar": the bar rule is positioned and its z-index is above the layer's; it fails when the bar is static).
- Method: test/visual/capture_table_menu.py (every table-editing cell-editor scenario of the visual campaign: a row handle is moved onto each button of the bar and the point is hit-tested; the buttons must answer, not the handle).
- Method: visual scenarios palette-slash/v19 and v20 (cited by the palette-slash scope) check the bar riding down with a tall table.
- Method: "Near the end of the table" is checked by the assertion of a bar not below the table end in the CR 034 test above; the exact translation value (usable top plus 4 minus the natural top, limited by the room to the table bottom) is the stickyBarShift formula and is not asserted.
- Criteria: A positive shift, the stuck mark, a bar inside the viewport and a bar not below the table end; the shift value (0 px) for the tall bar; the shift changing with the resize and the listeners removed at close; the scroll target equal to the previous offset minus the delta; no programmatic scroll in the three no-scroll cases; a new programmatic scroll when the status wraps and none when the size is unchanged.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TABLE-008](../../strs/table-editing/StRS-MDOKFSTUDIO-TABLE-008.md): A table bar locates the writer and edits rows and columns
<!-- okf:links:end -->
