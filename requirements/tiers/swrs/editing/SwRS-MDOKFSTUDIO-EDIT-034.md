---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-034
uuid: c8a30bbe-4a0c-46d3-b718-ca63a57fe503
title: A refused open or save keeps the typed text and says why
description: When the host refuses to open a block editor or to save its text,
  Markdown OKF Studio SHALL change nothing in the document and show the reason
  to the writer while keeping the text the writer typed.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-009
- StRS-MDOKFSTUDIO-EDIT-004
depends_on:
- SwRS-MDOKFSTUDIO-TRUST-013
- SwRS-MDOKFSTUDIO-EDIT-013
scenarios:
- id: S1
  title: Requests that match the document are accepted
- id: S2
  title: The host refuses what no longer fits the document
- id: S3
  title: A refused open leaves the frame without a text box
- id: S4
  title: The writer leaves a refused open
- id: S5
  title: The answer of another editor
- id: S6
  title: A refused save keeps the typed text
- id: S7
  title: Typing again saves again
- id: S8
  title: A save that fails after Cancel, or meets a change of the file, reopens
    the editor with the typed text and the reason
- id: S9
  title: A change of the file while the editor saves keeps the editor open with
    the typed text and the reason
- id: S10
  title: A failure the preview cannot show offers the text to copy
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/blockSourceEditor.ts
- src/page/features/detachedSave.ts
- src/session/features/blockEdits.ts
- src/session/features/detachedEdits.ts
- src/session/hostEvents.ts
tested_in_files:
- test/core/protocol/hostToPage.test.ts
- test/core/protocol/pageToHost.test.ts
- test/page/blockReq.requirements.test.ts
- test/page/runtimeDetachedSave.test.ts
- test/page/runtimeDetachedSaveEnds.test.ts
- test/page/runtimeDetachedSaveKinds.test.ts
- test/page/runtimeSaveEnds.test.ts
- test/session/blockReq.requirements.test.ts
- test/session/detachedSave.test.ts
default_owner_email: gaetan@xeberon.net
---

## A refused open or save keeps the typed text and says why

### Normative behavior

When the host refuses to open a block editor or to save its text, Markdown OKF Studio SHALL change
nothing in the document and show the reason to the writer while keeping the text the writer typed.

### Scenario S1 (nominal): Requests that match the document are accepted

| Input | Outcome |
| --- | --- |
| A previewEditOpen for the rendered revision of a document that has not changed | The block's source is sent |
| A first save whose originalText equals the block in the document | The edit is held and written |
| A first save for existing lines | The edit is held |

### Scenario S2 (refusal): The host refuses what no longer fits the document

| Input | Outcome |
| --- | --- |
| previewEditOpen when the lines no longer exist in the document, or the document was edited after the last render | The answer carries "The preview is stale. Refresh it before editing this block." and no page editor is registered |
| A first previewEditSave whose originalText differs from the block in the document, for example "Not the current source" | The answer carries "The source block changed while it was being edited." and nothing is written |
| A first previewEditSave for lines beyond the document, also the save of an insertion after a missing line, or a revision that does not fit | The answer carries "The preview is stale. Reopen the block before saving." and nothing is written |
| A previewEditSave with another editId, range, original text or revision than the held edit | The answer carries "The preview block edit is stale. Reopen the block before saving." and the document is unchanged |
| A previewEditOpen that names an older render than the host holds | The answer carries "The preview is out of date. Try again once it has refreshed." and no page editor is registered; the frame of the editor shows the reason |
| A previewEditCancel with another editId, range or revision than the held edit | The answer carries "The preview block edit is stale. Reopen the block before cancelling." and nothing changes |
| A previewEditSave or a previewEditCancel that names another document than the preview | The message is dropped without an answer and nothing changes |

### Scenario S3 (refusal): A refused open leaves the frame without a text box

- GIVEN an editor frame that shows "Loading Markdown source…" and a previewEditSource answer with the error "Another Markdown block is already being edited."
- WHEN it reaches the open frame
- THEN the frame has no text box and its status line, which is in the frame from the start, holds the message
- The frame gets a Close button, the Refresh button is enabled again, and the frame is the open editor only until the writer leaves it

### Scenario S4 (nominal): The writer leaves a refused open

- GIVEN the frame of a refused open
- WHEN the writer presses Escape, clicks Close, clicks Refresh or clicks another block
- THEN the frame closes without posting a cancel, and a click on another block opens that block

### Scenario S5 (boundary): The answer of another editor

- GIVEN an answer whose editId is not the open editor's
- WHEN it arrives
- THEN it is ignored

### Scenario S6 (refusal): A refused save keeps the typed text

- GIVEN an editor whose final save was refused
- WHEN the error arrives
- THEN the text box keeps the text, the status line shows the error and the editor is no longer finishing

### Scenario S7 (nominal): Typing again saves again

- GIVEN the same editor after a refused save
- WHEN the writer types again
- THEN the next autosave is posted and the key hint returns to the status line

### Scenario S8 (refusal): A save that fails after Cancel, or meets a change of the file, reopens the editor with the typed text and the reason

- GIVEN an editor whose final save is in flight and that the writer closed with Cancel or Escape
- WHEN the host answers with an error carrying unsavedText (a refusal, a rejected write, a source block that changed, a change of the file)
- THEN the page reopens the editor on that block with the same editor id and no previewEditOpen, the text box holds the typed text, the status line shows the reason, and the page posts previewEditReopen with reopened true
- AND the clicks and field opens that waited for the save are dropped
- AND until the page answers, the host keeps the editor id as the open page editor, so renders wait, and keeps the text

### Scenario S9 (refusal): A change of the file while the editor saves keeps the editor open with the typed text and the reason

- GIVEN a final save that is requested and not written, and a change of the document from outside the preview
- WHEN the change arrives
- THEN the host writes nothing, answers with the error "The file changed outside the preview before your text was saved. Copy your text, then reopen the block." carrying the text, and keeps the render waiting for the editor

### Scenario S10 (refusal): A failure the preview cannot show offers the text to copy

- GIVEN a failed detached save and a page that answers previewEditReopen with reopened false
- WHEN the host receives it
- THEN the host releases the edit, renders, and shows a warning with a "Copy text" action; picking it puts the kept text on the clipboard and dismissing it writes nothing

### Verification notes

- Method: test/page/blockReq.requirements.test.ts (refused open leaves the frame without a text box, `Escape and a click on another block leave the frame of a refused open`, answer of another editor, refused save keeps the typed text, typing again) with `a refused open leaves the frame without a text box and records the error` and `a refused save keeps the typed text and lets the next input save again`; the branch of the open is receiveBlockEditSource in src/page/features/blockSourceEditor.ts.
- Method: test/session/blockReq.requirements.test.ts (accepted requests, stale open, stale lines) with `an open for a document that changed since the render is refused and registers no editor` and `a first save for lines or an insertion point that do not exist is refused as stale`.
- Method: test/integration/previewEditing.test.ts (a mismatched originalText leaves the document unchanged; saves and cancels of mismatching edits); test/session/blockReq.requirements.test.ts asserts their message texts (`a save or a cancel that does not name the held edit is refused and changes nothing`).
- Method: test/session/detachedSave.test.ts (the text given back by every error answer to a final save and by no other, the reopen answer, the warning and its Copy text action, the outside change), test/page/runtimeDetachedSave.test.ts (the reopen, the retry with the identity of the first save, the dropped clicks) and test/core/protocol/pageToHost.test.ts with test/core/protocol/hostToPage.test.ts (the validators of previewEditSource and previewEditReopen).
- Criteria: the status text equals the host message and the frame of a refused open stays the open editor until the writer leaves it; the error is posted by postEditSourceError; currentSourceEdit returns nothing for the stale case; handleEditSave compares the originalText of a first save with the document slice; a later save compares every field of the held edit, and a cancel its edit id, document, revision, request id, range and blank run; lastPostedText is cleared so that the next text is posted.

### Related requirements

- SwRS-MDOKFSTUDIO-TRUST-013: the gate of each page message, including the stale write
- SwRS-MDOKFSTUDIO-EDIT-013: the outcome of a host source edit, including a failed apply

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-009](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-009.md): A writer's preview edits land exactly or are refused with a reason
  - [StRS-MDOKFSTUDIO-EDIT-004](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-004.md): A writer never loses text typed in a block editor
- Depends on:
  - [SwRS-MDOKFSTUDIO-TRUST-013](../trust/SwRS-MDOKFSTUDIO-TRUST-013.md): A page message reaches its handler only if the gate of its type passes
  - [SwRS-MDOKFSTUDIO-EDIT-013](SwRS-MDOKFSTUDIO-EDIT-013.md): A source edit made for the preview is one undo step and renders once
<!-- okf:links:end -->
