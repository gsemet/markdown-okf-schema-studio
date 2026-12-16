---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-136
uuid: fe62bdd8-de1a-4804-80cc-78868a2c0764
title: Edit mode shows a move handle beside each list item
description: While edit mode is on and a list has two items or more, Markdown
  OKF Studio SHALL show a handle beside each item, outside the list and centred
  on the first line of the item, and keep each handle on its item when the page
  is resized or rendered again.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-007
relates_to:
- SwRS-MDOKFSTUDIO-EDIT-045
scenarios:
- id: S1
  title: The handle beside its item
annotation_exemption: false
exemption_reason:
derived_by: []
default_owner_email: gaetan@xeberon.net
implemented_in_files:
- src/core/preview/styles/editModeStyles.ts
- src/page/features/editMode.ts
- src/page/features/listItemMove.ts
tested_in_files:
- test/core/preview/listItemHandleStyles.test.ts
- test/page/runtimeListItemMove.test.ts
- test/visual/capture_list_item_handles.py
- test/visual/listItemHandleScenarios.ts
---

## Edit mode shows a move handle beside each list item

### Normative behavior

While edit mode is on and a list has two items or more, Markdown OKF Studio SHALL show a handle beside each item, outside the list and centred on the first line of the item, and keep each handle on its item when the page is resized or rendered again.

### Scenario S1 (nominal): The handle beside its item

| Input | Outcome |
| --- | --- |
| Edit mode on, a list of two items or more | Each item shows the handle of the frontmatter list editor (named "Move list item") just left of its list, outside it, centred on the item's first line, with no hover needed |
| An item with sub-items, a nested list | The handle of the item stays on its first line; each item of the nested list has its own handle, left of the nested list |
| A list with less than a handle's width of room on its left (it fills the column in a narrow pane), or the alert or admonition that holds it | That block is pushed right by a handle's width, so every handle stays in the pane |
| The page is resized, or rendered again | The handles are placed again on their items as laid out now, in the next frame, reading each box once per pass |
| Edit mode switched off | The handles are gone and a pushed block returns to its place |
| A click on a handle | No editor opens; the pointer over a handle outlines the item it moves |

### Verification notes

- Method: test/page/runtimeListItemMove.test.ts (placement and push, nested lists, no handle on one-item, included and properties lists, containers, a click and the hover, one box read per pass in the next frame).
- Method: test/core/preview/listItemHandleStyles.test.ts (the shipped rules are scoped to edit mode, place the layer and the handles, push without a max-content width).
- Method: visual scenarios block-editing/v36 to v38 (handles in light, dark and cream at 900 px) and v39 (360 px pane: pushed blocks).
- Criteria: each handle rectangle lies left of its list or outermost container, inside the pane and centred on the item's first line within 2 px.

### Related requirements

- SwRS-MDOKFSTUDIO-EDIT-045: what a drag of the handle or Alt+Up and Alt+Down on it does.
- SwRS-MDOKFSTUDIO-TABLE-002: the row handles of a table, which these handles follow.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-007](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-007.md): A writer reorders blocks with arrows, keys and selections
- Relates to:
  - [SwRS-MDOKFSTUDIO-EDIT-045](SwRS-MDOKFSTUDIO-EDIT-045.md): List item handle reorders an item among its siblings in edit mode
<!-- okf:links:end -->
