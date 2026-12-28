---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-135
uuid: 3ad2c157-de40-4cb3-b799-48af9add7e4f
title: A change to an open block outside the preview ends its edit
description: When the document changes outside the preview while a block editor
  holds an open edit, Markdown OKF Studio SHALL follow the block through a
  change that does not touch it, and end the edit with an error that keeps the
  typed text when the change touches it.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-004
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-009
relates_to:
- SwRS-MDOKFSTUDIO-EDIT-031
scenarios:
- id: S1
  title: A change outside the open block
- id: S2
  title: A change inside the open block
- id: S3
  title: A table cell editor
- id: S4
  title: An outside change during a final save keeps the text unwritten and the
    editor open
annotation_exemption: false
exemption_reason:
derived_by: []
default_owner_email: gaetan@xeberon.net
implemented_in_files:
- src/core/state/blockRange.ts
- src/session/features/blockEdits.ts
tested_in_files:
- test/core/state/blockRange.test.ts
- test/host/previewTiming.test.ts
- test/page/blockReq.requirements.test.ts
- test/session/detachedSave.test.ts
- test/session/outsideChange.test.ts
---

## A change to an open block outside the preview ends its edit

### Normative behavior

When the document changes outside the preview while a block editor holds an open edit, Markdown OKF Studio SHALL follow the block through a change that does not touch it, and end the edit with an error that keeps the typed text when the change touches it.

### Scenario S1 (boundary): A change outside the open block

| Input | Outcome |
| --- | --- |
| Three characters inserted above the block in the text editor | The block offset grows by 3 and the editor stays open |
| A change at or after the end of the block | The offset is unchanged |
| Several changes in one event | They add up; their offsets refer to the text before the event |

### Scenario S2 (refusal): A change inside the open block

| Input | Outcome |
| --- | --- |
| A change that lies inside or across the block | The editor shows "The source block changed outside the preview while it was being edited. Copy your text, then reopen the block." with the typed text kept, and the lock is free for a new edit |
| An insertion editor (an empty block) and a change elsewhere | No conflict is reported; only a change at its own offset conflicts |

### Scenario S3 (boundary): A table cell editor

| Input | Outcome |
| --- | --- |
| A held edit of a table cell editor and an outside change (undo, redo, revert) that overlaps its table | No error is shown: the edit is released without writing and the render of the buffer reaches the page, whose content patch closes the editor (SwRS-MDOKFSTUDIO-TABLE-019); the text was autosaved live, so the buffer already holds it |
| The same change over a prose block editor | The conflict above applies |

### Scenario S4 (refusal): An outside change during a final save keeps the text unwritten and the editor open

- GIVEN a held edit whose final save is requested and not written
- WHEN the document changes from outside the preview
- THEN nothing is written, the page gets the error with the text, the host edit is released with the page editor kept and the render waits

### Verification notes

- Method: test/core/state/blockRange.test.ts (`STAB-06: a change before the open block shifts it by the inserted or removed length`, `STAB-06: a change at or after the end of the open block leaves it in place`, `STAB-06: several changes of one event add up; offsets refer to the text before the event`, `STAB-06: a change inside or across the open block is a conflict`, `STAB-06: an empty block (an insertion editor) conflicts only with a change at its offset`); the path through the host events: test/session/outsideChange.test.ts; the message in the open editor: test/page/blockReq.requirements.test.ts.
- Method: test/host/previewTiming.test.ts (a table cell editor): `an undo inside the table releases a held host edit without writing and renders`; test/core/state/editLock.test.ts: `a table cell editor records its source range at open and clears it when it closes`, `a change before the cell editor's table moves its range, one inside it overlaps`.
- Method: test/session/detachedSave.test.ts (the outside change during a final save).
- Criteria: sourceStartOffset and lastSavedText describe the block in the document; rebaseBlockRange returns the new start or the conflict and the host posts the error.

### Related requirements

- SwRS-MDOKFSTUDIO-EDIT-031: the edit the host holds for an open block, which this change ends.
- SwRS-MDOKFSTUDIO-TABLE-019: the cell editor that an outside change closes

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-004](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-004.md): A writer never loses text typed in a block editor
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-009](SwRS-MDOKFSTUDIO-EDIT-009.md): One edit at a time: an open editor blocks competing actions
- Relates to:
  - [SwRS-MDOKFSTUDIO-EDIT-031](SwRS-MDOKFSTUDIO-EDIT-031.md): The host holds an open block edit until its final save or close
<!-- okf:links:end -->
