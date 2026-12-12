---
type: SwRS
id: SwRS-MDOKFSTUDIO-BLOCK-191
uuid: 53242dc8-8f24-48f7-8315-e9454735a378
title: "The host holds an open block edit and ends it when the block changes"
description: "When a block editor saves for the first time, the host SHALL hold an
  edit lock for that block, and release it, running the page work that waited for
  it, when the final save is applied, the page reports the close of the editor or
  a reload, or the block changes in the document; a change inside the open block ends
  the edit with an error and keeps the text the writer typed."
project: markdown-okf-schema-studio
scope: block-editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-BLOCK-006
depends_on:
- SwRS-MDOKFSTUDIO-BLOCK-041
- SwRS-MDOKFSTUDIO-TRUST-052
- SwRS-MDOKFSTUDIO-TRUST-059
scenarios:
- id: S1
  title: First and later saves
- id: S2
  title: The final save or a cancel releases the lock
- id: S3
  title: The host asks once per editor to report its close
- id: S4
  title: The page reports the close of a watched editor
- id: S5
  title: The close of another editor releases nothing
- id: S6
  title: A reloaded page releases the lock
- id: S7
  title: A change outside the open block
- id: S8
  title: A change inside the open block
- id: S9
  title: A table cell editor
- id: S10
  title: The page closed the editor during its final save
- id: S11
  title: An outside change during a final save keeps the text unwritten and the
    editor open
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/state/blockRange.ts
- src/core/state/editLock.ts
- src/page/features/hostHandlers.ts
- src/session/features/blockEdits.ts
- src/session/features/detachedEdits.ts
tested_in_files:
- test/core/state/blockRange.test.ts
- test/core/state/editLock.test.ts
- test/host/previewTiming.test.ts
- test/integration/previewEditing.test.ts
- test/page/runtimeBlockEditor.test.ts
- test/session/detachedSave.test.ts
- test/session/editLockReadyRace.test.ts
default_owner_email: gaetan@xeberon.net
---

## The host holds an open block edit and ends it when the block changes

### Normative behavior

When a block editor saves for the first time, the host SHALL hold an edit lock for that block, and release it, running the page work that waited for it, when the final save is applied, the page reports the close of the editor or a reload, or the block changes in the document; a change inside the open block ends the edit with an error and keeps the text the writer typed.

### Scenario S1 (nominal): First and later saves

| Input | Outcome |
| --- | --- |
| An editor that posted its first autosave, the host handles it | The host holds an edit with the block's offset and the original text taken from the document |
| A held edit and a second save of the same editor | The original text is not read from the document again; the held edit and its last written text are used |

A first save that does not match the document is refused, see SwRS-MDOKFSTUDIO-BLOCK-216.

### Scenario S2 (nominal): The final save or a cancel releases the lock

- GIVEN a held edit with queued page work
- WHEN the final save is applied, or a cancel writes the original text back
- THEN the lock is released and the queued work runs, newest render last

### Scenario S3 (nominal): The host asks once per editor to report its close

| Input | Outcome |
| --- | --- |
| An open editor and a render to defer, the work is queued | previewEditorWatch with the editor id is posted |
| More work queued for the same editor | No second watch is posted |

### Scenario S4 (nominal): The page reports the close of a watched editor

| Input | Outcome |
| --- | --- |
| An open editor the host watches closes unchanged | previewEditClosed with its id is posted although no save was sent |
| A watch for an editor that is already closed, also for the next document | previewEditClosed is posted at once |
| An editor the host does not watch closes | The close stays silent |

### Scenario S5 (boundary): The close of another editor releases nothing

| Input | Outcome |
| --- | --- |
| An open editor and previewEditClosed of another editor id | The work keeps waiting |
| previewEditClosed of the open editor | The work runs |

### Scenario S6 (boundary): A reloaded page releases the lock

| Input | Outcome |
| --- | --- |
| A held edit and a previewReady with another requestId | The lock is released and the queued work runs, so another block can be edited |
| A previewReady of the same render that reports no open editor | The lock is released |
| A previewReady of the same render that reports an open editor | The lock is kept |
| A previewReady of the render the edit opened on, the first the page reports for it, when the edit opened before the page reported ready | The lock is kept, whatever it reports about an editor: it is the page finishing its load, and the edit's own editor is not open on it yet |
| The next previewReady of that render that reports no open editor | The lock is released |
| A previewReady without a lock | Nothing is released |
| Time passes with no event | The lock is not released |

### Scenario S7 (boundary): A change outside the open block

| Input | Outcome |
| --- | --- |
| Three characters inserted above the block in the text editor | The block offset grows by 3 and the editor stays open |
| A change at or after the end of the block | The offset is unchanged |
| Several changes in one event | They add up; their offsets refer to the text before the event |

### Scenario S8 (refusal): A change inside the open block

| Input | Outcome |
| --- | --- |
| A change that lies inside or across the block | The editor shows "The source block changed outside the preview while it was being edited. Copy your text, then reopen the block." with the typed text kept, and the lock is free for a new edit |
| An insertion editor (an empty block) and a change elsewhere | No conflict is reported; only a change at its own offset conflicts |

### Scenario S9 (boundary): A table cell editor

| Input | Outcome |
| --- | --- |
| A held edit of a table cell editor and an outside change (undo, redo, revert) that overlaps its table | No error is shown: the edit is released without writing and the render of the buffer reaches the page, whose content patch closes the editor (SwRS-MDOKFSTUDIO-TABLE-119); the text was autosaved live, so the buffer already holds it |
| The same change over a prose block editor | The conflict above applies |

### Scenario S10 (boundary): The page closed the editor during its final save
| Input | Outcome |
| --- | --- |
| previewEditClosed with detached for the editor of the held edit | The edit completes with no restore and is always answered with previewEditSource done |
| An open that arrives while the edit is detached | It is held, at most one: a later open replaces it and the replaced one is answered "Another Markdown block is already being edited."; it is handled with its usual checks when the edit succeeds and refused when it fails |
| A previewReady that reports an open editor while the edit is detached | The lock is kept |
| A previewReady that reports none, a page replaced or a document switch | The detached edit is released |
| The release of a detached edit while a newer page editor is recorded | Only the host hold is freed; the render keeps waiting for the newer editor |
| A failure or an outside change of a detached edit | The page editor lock of the failed edit is kept until previewEditReopen; with reopened false the edit is released, the preview renders and the Copy text warning is shown |

### Scenario S11 (refusal): An outside change during a final save keeps the text unwritten and the editor open
- GIVEN a held edit whose final save is requested and not written
- WHEN the document changes from outside the preview
- THEN nothing is written, the page gets the error with the text, the host edit is released with the page editor kept and the render waits

### Related requirements

- SwRS-MDOKFSTUDIO-TABLE-119: the cell editor that an outside change closes
- SwRS-MDOKFSTUDIO-BLOCK-193: the page updates that wait for the lock
- SwRS-MDOKFSTUDIO-BLOCK-216: a first save that does not match is refused
- SwRS-MDOKFSTUDIO-BLOCK-259: the accepted shape of previewEditClosed

### Verification notes

- Method: test/core/state/editLock.test.ts (lock held and released, queued work runs once, reload and ready cases: `reloads are deferred while held and flushed once on release`, `a previewReady with another requestId releases the lock (STAB-02)`, `previewReady without a lock releases nothing`, `a ready report of another render hands back the queued work`, `a ready of the same render that reports no open editor releases the lock`, `time alone never releases the lock`).
- Method: test/integration/previewEditing.test.ts (an autosave during an edit does not render until the edit ends; open a block, autosave, reload, open another).
- Method: test/host/previewTiming.test.ts (watch once, close of another editor id: `renders wait while the page has an inline editor open, and the newest one arrives on its close`, `a close of another editor id releases nothing`).
- Method: test/page/runtimeBlockEditor.test.ts (`STAB-03: an editor the host watches reports its close; without a watch the close stays silent`, `STAB-03: a watch for an editor that is already closed is answered at once`, `STAB-03: a watch sent while the host already follows another document is still answered`).
- Method: test/core/state/blockRange.test.ts (`STAB-06: a change before the open block shifts it by the inserted or removed length`, `STAB-06: a change at or after the end of the open block leaves it in place`, `STAB-06: several changes of one event add up; offsets refer to the text before the event`, `STAB-06: a change inside or across the open block is a conflict`, `STAB-06: an empty block (an insertion editor) conflicts only with a change at its offset`); the controller path trackOutsideChange through the host events has no test.
- Method: test/host/previewTiming.test.ts (a table cell editor): `an undo inside the table releases a held host edit without writing and renders`; test/core/state/editLock.test.ts: `a table cell editor records its source range at open and clears it when it closes`, `a change before the cell editor's table moves its range, one inside it overlaps`.
- Method: test/session/editLockReadyRace.test.ts (S6: the first ready report of the render an edit opened on keeps the lock and no render follows a change; a later report with no editor, a page already ready and a newer render still release it) and test/core/state/editLock.test.ts (`an edit opened before the page was ready keeps its lock through the first ready report of its render`).
- Method: test/session/detachedSave.test.ts (the detached edit, its answers, the held open, the lock kept by a newer editor, the outside change).
- Criteria: sourceStartOffset and lastSavedText describe the block in the document; releaseActiveBlockEdit runs the queued work once; watchedPageEditorId remembers the editor; the close message is addressed by the editor id only and closePageEditor compares the editor id; onPreviewReady releases only in the cases above; rebaseBlockRange returns the new start or the conflict and the host posts the error.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-BLOCK-006](../../strs/block-editing/StRS-MDOKFSTUDIO-BLOCK-006.md): Typed text is saved, survives updates and is never lost on leaving
- Depends on:
  - [SwRS-MDOKFSTUDIO-BLOCK-041](SwRS-MDOKFSTUDIO-BLOCK-041.md): One edit at a time: an open editor blocks other edits, opens and refreshes
  - [SwRS-MDOKFSTUDIO-TRUST-052](../trust-security/SwRS-MDOKFSTUDIO-TRUST-052.md): Every page message has a registered type and a valid envelope before any handler runs
  - [SwRS-MDOKFSTUDIO-TRUST-059](../trust-security/SwRS-MDOKFSTUDIO-TRUST-059.md): The page accepts only registered host messages addressed to its render
<!-- okf:links:end -->
