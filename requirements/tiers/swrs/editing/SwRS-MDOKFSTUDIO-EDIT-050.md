---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-050
uuid: c9aca100-242f-4db3-996f-3b6d96ac404c
title: A blank-line block takes the arrows, Enter and a click
description: When a writer reaches a blank-line block with the arrows, presses
  Enter on it or clicks it, Markdown OKF Studio SHALL select it or open an
  insertion editor in its place, stopping on each blank-line block in line
  order.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-006
- StRS-MDOKFSTUDIO-EDIT-009
scenarios:
- id: S1
  title: Arrows, Enter and a click
- id: S2
  title: Arrows, Shift+Arrow and a click inside a list
- id: S3
  title: Delete needs the selection
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/blockSelectionView.ts
tested_in_files:
- test/page/runtimeBlankLines.test.ts
- test/page/runtimeBlankLinesContainers.test.ts
default_owner_email: gaetan@xeberon.net
---

## A blank-line block takes the arrows, Enter and a click

### Normative behavior

When a writer reaches a blank-line block with the arrows, presses Enter on it or clicks it, Markdown
OKF Studio SHALL select it or open an insertion editor in its place, stopping on each blank-line
block in line order.

### Scenario S1 (nominal): Arrows, Enter and a click

- GIVEN edit mode on and two blank-line blocks between two blocks
- WHEN the writer presses Down from the block above, presses Down again, presses Enter on a blank-line block, or clicks it
- THEN Down stops on the first blank-line block, then on the second, then on the block below, and Enter or a click opens an insertion editor in the place of that one blank line

### Scenario S2 (nominal): Arrows, Shift+Arrow and a click inside a list

- GIVEN edit mode on and a list that holds blank-line blocks
- WHEN the writer presses Down from the selected list, Up from the block after it, Shift+Up or Shift+Down from one of its blank-line blocks, or clicks one
- THEN Down stops on each blank-line block of the list in line order and then on the block after the list, Up walks back, Shift+Up or Shift+Down starts the block selection on the list or on the block after it, and a click opens the insertion editor of the run, not the list item editor

### Scenario S3 (boundary): Delete needs the selection

- GIVEN a blank-line block that is only focused, and one that is selected
- WHEN the writer presses Delete or Backspace
- THEN nothing happens for the focused one and previewBlankRunDelete is posted for the selected one, for that one line
- AND the block is never part of a block selection range, a move, or a copy or cut

### Verification notes

- Method: test/page/runtimeBlankLines.test.ts (keys, click, selection, ranges, copy and cut; Down stops on each block of a range, Enter on the second block opens that line; the status says "Blank line selected").
- Method: the list cases of test/page/runtimeBlankLines.test.ts (order of the stops, Shift+Arrow, click).
- Criteria: a blank-line block has no data-sphinx-source-line, so the block commands never see it.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-006](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-006.md): A writer adds blocks and starts an empty document from the preview
  - [StRS-MDOKFSTUDIO-EDIT-009](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-009.md): A writer's preview edits land exactly or are refused with a reason
<!-- okf:links:end -->
