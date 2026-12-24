---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-138
uuid: c251b701-9714-47c7-a675-2af0a84619a8
title: Edit handles that take no room are built near the viewport
description: "While edit mode is on, the page SHALL build the handles of tables, list
  items and blocks near the viewport, keep them while their block does not change,
  rebuild them when a content change replaces their block, and build those of every
  block before the first Tab outside an open block editor moves the focus."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-007
scenarios:
- id: S1
  title: Handles are built near the viewport
- id: S2
  title: The first Tab builds the rest
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/editMode.ts
- src/page/features/handleZone.ts
tested_in_files:
- test/page/editHandlesNearViewportInChromium.test.ts
default_owner_email: gaetan@xeberon.net
---

## Edit handles that take no room are built near the viewport

### Normative behavior

While edit mode is on, the page SHALL build the handles of tables, list items and blocks near the
viewport, keep them while their block does not change, rebuild them when a content change replaces
their block, and build those of every block before the first Tab outside an open block editor moves
the focus.

### Scenario S1 (nominal): Handles are built near the viewport

- GIVEN a document of 250 blocks that holds tables and lists, and edit mode turned on at the top
- WHEN the page has drawn
- THEN the blocks inside the measured zone (the viewport and one viewport on each side) have their insert points and handles, and a block farther away has none until it comes into the zone
- AND edit mode turned on after a scroll, one that stayed inside the zone measured before included, builds the handles of the zone around the position the page is at then, once, and the page does not move

### Scenario S2 (boundary): The first Tab builds the rest

- GIVEN edit mode on and handles built for the blocks near the viewport only
- WHEN the writer presses Tab for the first time
- THEN the handles of every other block are built before the focus moves, and the Tab order is the one of a page that built every handle at once; a Tab pressed while a block editor holds the focus builds none

### Verification notes

- Method: test/page/editHandlesNearViewportInChromium.test.ts records the Tab list of a page of ten groups of blocks in Chromium (the list of test/page/editHandlesTabOrder.ts was recorded on the code that built every handle at once); the block layout of the measured zone is src/page/features/blockLayout.ts.
- Method (S1, after a scroll): test/page/editHandlesNearViewportInChromium.test.ts, "edit mode turned on after a scroll builds the bars of the blocks near the view as it is now": the shipped zone margin, a scroll of less than one viewport, then edit mode on; every top-level block that starts in the viewport or within one viewport of it has its insert point, the scroll position is the same before and after, and the handles are built once.
- Criteria: the Tab list equals the recorded list; the elements a toggle adds do not grow with the document.
- Statement details moved here: the handles are the row and column handles of tables, the handles of list items and the insert points of the blocks; the Tab order is the same as with every handle built.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-007](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-007.md): A writer reorders blocks with arrows, keys and selections
<!-- okf:links:end -->
