---
type: StRS
id: StRS-MDOKFSTUDIO-EDIT-007
uuid: 9385d428-c83a-45dc-8d0a-62665d75f7c1
title: "A writer reorders blocks with arrows, keys and selections"
description: "When a writer clicks an arrow of an insert point or presses Alt+Up or
  Alt+Down in edit mode, Markdown OKF Studio SHALL move the block, or the selected
  run of blocks, past its neighbour in one edit, keep it at the same place on the
  screen and keep the selection."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Move a block with an arrow
- id: S2
  title: Move a block with the keyboard
- id: S3
  title: Move a list item
user_need: "A writer needs to swap a block or a selected run of blocks with its neighbour
  by one click on an arrow or one key press, also while editing the block, so that
  typing continues at the same place and one undo reverts the move."
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-020
- SwRS-MDOKFSTUDIO-EDIT-021
- SwRS-MDOKFSTUDIO-EDIT-022
- SwRS-MDOKFSTUDIO-EDIT-023
- SwRS-MDOKFSTUDIO-EDIT-024
- SwRS-MDOKFSTUDIO-EDIT-027
- SwRS-MDOKFSTUDIO-EDIT-045
- SwRS-MDOKFSTUDIO-EDIT-136
- SwRS-MDOKFSTUDIO-EDIT-138
- SwRS-MDOKFSTUDIO-EDIT-139
- SwRS-MDOKFSTUDIO-EDIT-140
- SwRS-MDOKFSTUDIO-TRUST-003
- SwRS-MDOKFSTUDIO-TRUST-013
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-009
- SwRS-MDOKFSTUDIO-EDIT-013
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/editing.test.ts
accepted_in_files:
- test/integration/acceptance/block-editing.acceptance.ts
- test/integration/listItemMoves.ts
- test/integration/realInput/blockKeys.ts
---

## A writer reorders blocks with arrows, keys and selections

### Normative behavior

When a writer clicks an arrow of an insert point or presses Alt+Up or Alt+Down in edit mode,
Markdown OKF Studio SHALL move the block, or the selected run of blocks, past its neighbour in one
edit, keep it at the same place on the screen and keep the selection.

### Preserved stakeholder intent

Writers expect to reorder sections without cutting and pasting lines.

Writers expect keyboard users to reorder blocks as easily as mouse users.

Writers expect to move a group of blocks as easily as one.

Writers expect to reorder the items of a list as they reorder the rows of a table: an item of any
list, inside an alert or an admonition too, moves among its sibling items by a handle on its left,
shown in edit mode, by a drag or by Alt+Up or Alt+Down, with its sub-items and blocks, in one edit.

A writer needs to swap a block or a selected run of blocks with its neighbour by one click on an
arrow or one key press, also while editing the block, so that typing continues at the same place and
one undo reverts the move.

### Rationale and constraints

- Arrows are disabled at the ends of the document and next to an included block, and are absent on the properties bar and on Start writing.
- A move refused after an arrow click shows a reason next to the insert point.
- The chord in the text box is Cmd+Alt on macOS and Ctrl+Alt elsewhere; plain Option or Alt with an arrow keeps word navigation.
- A repeated key does not move the block twice.
- The selection stays on the moved blocks after the move, also if the preview reloads meanwhile.
- A list item moves only among its sibling items, with its sub-items and blocks; an ordered list keeps its numbers in order, and a list in a quote, an alert or an admonition keeps its prefix on every line.

### Use case diagram

Moving a block with an arrow or with the keyboard.

```mermaid
sequenceDiagram
    actor Writer
    participant Preview
    participant VSCode as VS Code
    participant File
    Writer->>Preview: clicks an arrow, or presses Alt+ArrowUp or Alt+ArrowDown
    Preview->>VSCode: swap the block with its neighbour
    alt ranges do not match the document
        VSCode-->>Preview: refused with a reason
    else swap accepted
        VSCode->>File: replace the lines from the first block to the second
        VSCode-->>Preview: one undo step, one render
        Preview-->>Writer: block at its new place
    end
```

### Main paths

#### Path S1: Move a block with an arrow

1. Edit mode is on
   - SwRS-MDOKFSTUDIO-EDIT-020: the writer clicks an enabled arrow of an insert point and the page asks the host to swap the block with its neighbour
   - Option SwRS-MDOKFSTUDIO-EDIT-020 (boundary): the arrows are disabled at the ends of the document
   - Option SwRS-MDOKFSTUDIO-EDIT-023 (refusal): the arrows beside an included block are disabled
2. The host is asked to swap the block with its neighbour
   - SwRS-MDOKFSTUDIO-EDIT-021: the host replaces only the lines from the first block to the second, keeping the blank separator
   - Option SwRS-MDOKFSTUDIO-EDIT-022 (refusal): a move whose ranges do not match the document is refused with a reason
3. The two blocks are swapped in the document
   - SwRS-MDOKFSTUDIO-EDIT-013: the swap is one undo step and the preview renders once
4. The block is at its new place and one undo reverts the move

#### Path S2: Move a block with the keyboard

1. A body block is focused in edit mode
   - SwRS-MDOKFSTUDIO-EDIT-024: Alt+ArrowUp or Alt+ArrowDown requests the move and focuses the block at its new place
   - Option SwRS-MDOKFSTUDIO-EDIT-027 (nominal): with blocks selected the whole selection moves
2. The host is asked to swap the block with its neighbour
   - SwRS-MDOKFSTUDIO-EDIT-021: the host replaces only the lines from the first block to the second, keeping the blank separator
3. The two blocks are swapped in the document
   - SwRS-MDOKFSTUDIO-EDIT-013: the swap is one undo step and the preview renders once
4. The block is at its new place and one undo reverts the move

#### Path S3: Move a list item

1. Edit mode is on and a list has two items or more
   - SwRS-MDOKFSTUDIO-EDIT-045: the writer drags the handle of an item onto a sibling, or presses Alt+Up or Alt+Down on it, and the page saves the list's lines with the item moved
   - Option SwRS-MDOKFSTUDIO-EDIT-045 (refusal): a drop in place or over another list, an open editor or an unreadable source moves nothing
   - Option SwRS-MDOKFSTUDIO-EDIT-136 (nominal): edit mode shows a move handle beside each list item
2. The list's lines are saved with the item at its new place
   - SwRS-MDOKFSTUDIO-EDIT-013: the save is one undo step and the preview renders once
3. The item is at its new place, the numbers of an ordered list in order, and one undo reverts the move

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-020](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-020.md): The up and down arrows of an insert point move its block
  - [SwRS-MDOKFSTUDIO-EDIT-021](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-021.md): The host swaps two blocks in one edit and keeps their separators
  - [SwRS-MDOKFSTUDIO-EDIT-022](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-022.md): The host refuses moves and clipboard edits for mismatched ranges
  - [SwRS-MDOKFSTUDIO-EDIT-023](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-023.md): An included block is refused by moves, clipboard edits and selection
  - [SwRS-MDOKFSTUDIO-EDIT-024](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-024.md): Alt+Up and Alt+Down move the focused block, also from the text box
  - [SwRS-MDOKFSTUDIO-EDIT-027](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-027.md): A block selection moves as a whole
  - [SwRS-MDOKFSTUDIO-EDIT-045](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-045.md): List item handle reorders an item among its siblings in edit mode
  - [SwRS-MDOKFSTUDIO-EDIT-136](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-136.md): Edit mode shows a move handle beside each list item
  - [SwRS-MDOKFSTUDIO-EDIT-138](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-138.md): Edit handles that take no room are built near the viewport
  - [SwRS-MDOKFSTUDIO-EDIT-139](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-139.md): Turning edit mode on or off and opening a block read no more than what is near
  - [SwRS-MDOKFSTUDIO-EDIT-140](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-140.md): Edit handles are gone, unreachable and left out of the export with edit mode off
  - [SwRS-MDOKFSTUDIO-TRUST-003](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-003.md): The host handles page messages the same whatever the trust
  - [SwRS-MDOKFSTUDIO-TRUST-013](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-013.md): A page message reaches its handler only if the gate of its type passes
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-009](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-009.md): One edit at a time: an open editor blocks competing actions
  - [SwRS-MDOKFSTUDIO-EDIT-013](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-013.md): A source edit made for the preview is one undo step and renders once
<!-- okf:links:end -->
