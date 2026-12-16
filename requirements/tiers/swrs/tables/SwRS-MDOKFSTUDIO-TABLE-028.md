---
type: SwRS
id: SwRS-MDOKFSTUDIO-TABLE-028
uuid: 1efc0595-adac-4b68-b22f-cc1c1735dd3a
title: "The table bar paints above the row and column handles"
description: "While a cell editor is open in a pipe table or a list-table, Markdown
  OKF Studio SHALL paint the table bar above the row and column handles, so that no
  handle takes a press meant for a button of the bar."
project: markdown-okf-schema-studio
scope: tables
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-TABLE-004
relates_to:
- SwRS-MDOKFSTUDIO-TABLE-011
scenarios:
- id: S1
  title: A handle on a button of the bar
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/styles/tableEditStyles.ts
tested_in_files:
- test/build/test_table_bar_flow.py
- test/core/preview/previewStyles.test.ts
- test/visual/capture_table_menu.py
default_owner_email: gaetan@xeberon.net
---

## The table bar paints above the row and column handles

### Normative behavior

While a cell editor is open in a pipe table or a list-table, Markdown OKF Studio SHALL paint the table bar above the row and column handles, so that no handle takes a press meant for a button of the bar.

### Scenario S1 (boundary): A handle on a button of the bar
| Input | Outcome |
| --- | --- |
| A row or column handle whose box lies on a button of the bar | The press on the button reaches the button: the bar is positioned in the flow (no offset) with a z-index above the handle layer, so the handle does not take it |

### Verification notes

- Method: test/core/preview/previewStyles.test.ts, unit test CR 168: the table toolbar paints above the row and column handle layer ("A handle on a button of the bar": the bar rule is positioned and its z-index is above the layer's; it fails when the bar is static).
- Method: test/visual/capture_table_menu.py (every table-editing cell-editor scenario of the visual campaign: a row handle is moved onto each button of the bar and the point is hit-tested; the buttons must answer, not the handle).
- Criteria: The bar rule is positioned and its z-index is above the handle layer; a press on a button of the bar under a handle reaches the button.

### Related requirements

- SwRS-MDOKFSTUDIO-TABLE-011: the table bar that this behaviour keeps visible and in reach

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-TABLE-004](../../strs/tables/StRS-MDOKFSTUDIO-TABLE-004.md): A writer sees and edits table rows and columns from a table bar
- Relates to:
  - [SwRS-MDOKFSTUDIO-TABLE-011](SwRS-MDOKFSTUDIO-TABLE-011.md): The table bar stays visible while a cell editor is open
<!-- okf:links:end -->
