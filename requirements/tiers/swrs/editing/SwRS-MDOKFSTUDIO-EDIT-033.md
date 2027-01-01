---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-033
uuid: 09afd9e2-5e8c-4d91-b907-2730cc5a4638
title: Open editors are saved before the page hides or leaves the document
description: When the page hides, closes or leaves the document, or the writer
  turns edit mode off, Markdown OKF Studio SHALL save the text typed in every
  open editor first, waiting only a short bounded time for the page and the
  document.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-004
- StRS-MDOKFSTUDIO-TABLE-001
- StRS-MDOKFSTUDIO-PREVIEW-015
depends_on: []
scenarios:
- id: S1
  title: Hiding the page posts the pending autosave
- id: S2
  title: The host asks the page to save its editors before it switches document
- id: S3
  title: The page saves its open editors and then answers the flush
- id: S4
  title: Answers and flags of the flush
- id: S5
  title: Link and Back right after typing save first
- id: S6
  title: The host applies pending saves before it moves
- id: S7
  title: The host never waits long
- id: S8
  title: A save refused during a flush warns that the text was not saved
- id: S9
  title: Turning edit mode off saves an open cell
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/core/preview/flushWait.ts
- src/page/features/blockEditor.ts
- src/page/features/editMode.ts
- src/page/features/hostHandlers.ts
- src/page/modules/historyControls.ts
- src/page/modules/linkNavigation.ts
- src/session/features/blockEdits.ts
- src/session/features/history.ts
- src/session/features/links.ts
tested_in_files:
- test/integration/previewHistory.test.ts
- test/integration/realInput/flushBeforeNavigate.ts
- test/page/fmtableReqTable.requirements.test.ts
- test/page/linkEditModeClick.test.ts
- test/page/runtimeBlockEditor.test.ts
- test/page/runtimeEditorFlush.test.ts
- test/session/blockReq.requirements.test.ts
- test/session/toolbarReq.requirements.test.ts
- test/walks/preview.test.ts
default_owner_email: gaetan@xeberon.net
---

## Open editors are saved before the page hides or leaves the document

### Normative behavior

When the page hides, closes or leaves the document, or the writer turns edit mode off, Markdown OKF
Studio SHALL save the text typed in every open editor first, waiting only a short bounded time for
the page and the document.

### Scenario S1 (nominal): Hiding the page posts the pending autosave

| Input | Outcome |
| --- | --- |
| A block editor with an autosave timer pending, and pagehide fires | The autosave is posted at once, without waiting for its 400 ms timer; no final save is posted and the editor stays open |
| The same, and visibilitychange to hidden fires | The same outcome |
| A cell editor with typed text waiting for its autosave, and the window pagehide event or visibilitychange to hidden fires | One non-final previewEditSave with the typed text is posted and the editor is not closed |
| No pending edit, or a page that stays visible, and a hide event fires | Nothing is posted |
| A cell editor whose last text is already posted, and the page is hidden | No previewEditSave is posted |

### Scenario S2 (nominal): The host asks the page to save its editors before it switches document

- GIVEN an open editor with typed text and a click on a link to another file
- WHEN the host starts the switch
- THEN previewFlushEdit is posted before the new document renders and the host waits for the answer
- The same holds for Back and for a tab switch

### Scenario S3 (nominal): The page saves its open editors and then answers the flush

- GIVEN an open block editor with typed text, or an open cell editor with text in its text box that the table model has not yet received
- WHEN previewFlushEdit arrives
- THEN the extension copies the text of the cell text box into the table model, posts the final save of every open editor with flush true and then posts previewEditFlushed with the flush id and flushed true

### Scenario S4 (boundary): Answers and flags of the flush

| Input | Outcome |
| --- | --- |
| previewFlushEdit arrives and no editor is open | previewEditFlushed with flushed false is posted |
| A block editor or no editor is open and a flush runs | The table branch (copy of the cell text) is skipped |
| A save by Done | The previewEditSave has no flush field |
| A page that has not reported ready (or a disposed preview) and a switch starts | No flush is posted and the switch goes on |

### Scenario S5 (nominal): Link and Back right after typing save first

| Input | Outcome |
| --- | --- |
| An editor with typed text and a click on a link to another file | The final save is posted first, then previewLink |
| An editor with typed text and Back is pressed | The final save is posted first, then previewHistoryGo |
| A link to an anchor in the same page is clicked | The open editor is kept and no save is posted |
| An open editor without changes and Back is pressed | Only the navigation is posted |
| A block or cell editor is open and the writer presses on a link that the click opens (Cmd/Ctrl or middle click in edit mode, or a link a plain click follows) | The press leaves the focus in the editor, so nothing is saved or moved before the click; the link is opened after the save, however long the button is held |
| The same press where the click edits the block or the field instead of opening the link | The press is left alone |

### Scenario S6 (nominal): The host applies pending saves before it moves

- GIVEN a final save posted just before Back or just before a link to another file
- WHEN the host handles previewHistoryGo or previewLink
- THEN the document holds the saved text before the other document or file opens
- With no edit in flight the host moves or resolves the link at once

### Scenario S7 (boundary): The host never waits long

| Input | Outcome |
| --- | --- |
| A page that never answers the flush | The switch continues after 1.5 seconds (FLUSH_WAIT_MS is 1500) |
| A save that stays pending while the host waits for settling | The switch continues after a further 1.5 seconds |

### Scenario S8 (refusal): A save refused during a flush warns that the text was not saved

- GIVEN a flushed save of the block at lines 5-7 that the host refuses
- WHEN the refusal is posted
- THEN a warning starts with "Markdown OKF-Schema Studio could not save the text you typed in the block at lines 5-7", gives the refusal reason and ends with "That text was not saved."
- A refused save that is not a flush shows no warning; the editor shows the reason

### Scenario S9 (nominal): Turning edit mode off saves an open cell

| Input | Outcome |
| --- | --- |
| A cell edited and the edit mode button pressed | A final previewEditSave with the edited table is posted |
| A cell editor unchanged, or still waiting for the host source, and edit mode turns off | The editor closes without a save |

### Verification notes

- Method: test/page/runtimeBlockEditor.test.ts (hiding the page, block editor rows, nothing pending) with `pagehide flushes a pending autosave without waiting for the timer`, `visibilitychange to hidden flushes a pending autosave without waiting for the timer` and `hide events post nothing when no edit is pending or the page stays visible`.
- Method: test/page/runtimeEditorFlush.test.ts (hiding the page with a cell editor, the page saves its open editors, answers and flags, link and Back right after typing) with `CR 025: a host flush request saves the open editor first, then answers`, `CR 025: a host flush request without an open editor only answers`, `CR 025: a host flush request saves the typed text of an open table cell`, `CR 025: pagehide saves the typed text of an open table cell`, `CR 025: following a link right after typing posts the final save before the link`, `CR 025: an anchor link inside the page keeps the open editor`, `CR 025: Back right after typing posts the final save before previewHistoryGo`, `CR 025: Back with an untouched editor open posts only the navigation` and `CR 025: a flushed block save carries the flush flag, a normal save does not`.
- Method: test/page/linkEditModeClick.test.ts (the press on a link with an editor open) with `edit mode: with an editor open, the press on a link that navigates keeps the focus in the editor` and `edit mode: with an editor open, a plain press on a link value that edits its field is left alone`; test/walks/preview.test.ts (a held press on a link opens it from an editor with typed or unchanged text) with the two `walk PREVIEW-015 S1: a held press on a link` walks.
- Method: test/integration/realInput/flushBeforeNavigate.ts (host asks the page to save before it switches, link and Back rows): real-input scenarios scenarioFlushBeforeLink, scenarioFlushBeforeBack and scenarioFlushBeforeTabSwitch (screenshot block-editing/r24).
- Method: test/core/preview/flushWait.test.ts (the host never waits long, refused flush warning) with `CR 025: waitForSettled gives up after the timeout, so a stuck save never blocks a navigation`, `CR 025: waitForAnswer resolves true on the answer and false on silence` and `CR 025: the flush refusal warning names the field and says the text was not saved`; test/session/blockReq.requirements.test.ts covers the warning the host shows after a refused flushed save.
- Method: test/integration/previewHistory.test.ts (the host applies pending saves before Back: the text typed in the block editor is in the document after Back); the step settleHostEdits is run by the link test below, which only adds a stand-in string to pendingSaves and runs no frontmatter save, and no test holds a pending block edit in it.
- Method: test/session/toolbarReq.requirements.test.ts (following a link applies the pending saves before the link is resolved).
- Method: test/page/fmtableReqTable.requirements.test.ts (turning edit mode off saves a changed open cell and closes an unchanged or loading one without a save).
- Criteria: flushPageEdits posts the message only for a live, ready page; the answer follows the saves on the same channel; state.flushingEditors is set only around the flush save; flushPendingAutosave runs for both hide events; the saved table contains the typed text of the cell; the cell test (`CR 025: pagehide saves the typed text of an open table cell`) checks that one non-final previewEditSave whose editedText contains the typed text is posted and that the editor stays open, for both hide events; flushRefusalMessage builds the warning; settleHostEdits runs before the link is resolved and before the history move; FLUSH_WAIT_MS is 1500; a final save for a changed cell and no message for an unchanged or still loading one.
The two waits of 1.5 seconds (FLUSH_WAIT_MS) are stated in scenario S7.

### Related requirements

- SwRS-MDOKFSTUDIO-EDIT-042: the shape of previewEditFlushed
- SwRS-MDOKFSTUDIO-EDIT-010: the autosave of an open editor

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-004](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-004.md): A writer never loses text typed in a block editor
  - [StRS-MDOKFSTUDIO-TABLE-001](../../strs/tables/StRS-MDOKFSTUDIO-TABLE-001.md): A writer edits a table cell in place and never loses the text
  - [StRS-MDOKFSTUDIO-PREVIEW-015](../../strs/preview/StRS-MDOKFSTUDIO-PREVIEW-015.md): A reader goes Back and Next through links without losing typed text
<!-- okf:links:end -->
