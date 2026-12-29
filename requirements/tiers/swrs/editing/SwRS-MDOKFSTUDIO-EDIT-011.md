---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-011
uuid: 5177a270-d725-4fc3-ae20-8ababe86e00d
title: Done, Cmd/Ctrl+Enter or leaving the text box commits the edit
description: When a writer presses Done, presses Cmd/Ctrl+Enter in the text box,
  or moves the focus from the text box outside the editor frame, Markdown OKF
  Studio SHALL save the final text of the open editor and close it, sending
  nothing when the text equals the original and nothing was autosaved.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-004
- StRS-MDOKFSTUDIO-EDIT-014
- StRS-MDOKFSTUDIO-EDIT-012
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-013
- SwRS-MDOKFSTUDIO-EDIT-079
scenarios:
- id: S1
  title: Done with changes
- id: S2
  title: The host refuses the final save
- id: S3
  title: Cmd or Ctrl with Enter
- id: S4
  title: Leaving the text box
- id: S5
  title: Moving the focus inside the editor or into a host dialog does not
    commit
- id: S6
  title: An editor whose text is unchanged closes without a save
- id: S7
  title: A second final save is refused while the first is in flight
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/blockEditor.ts
- src/page/features/blockSourceEditor.ts
- src/page/modules/hostRequests.ts
tested_in_files:
- test/integration/gridCardEditorBlur.test.ts
- test/integration/realInput/blockKeys.ts
- test/page/blockReq.requirements.test.ts
- test/page/modules/hostRequests.test.ts
- test/page/runtimeBlockEditor.test.ts
- test/page/runtimeBlockMoves.test.ts
- test/page/runtimeEditPalette.test.ts
- test/page/runtimeFindFromBlockEditor.test.ts
- test/page/runtimeGridCardEditorBlur.test.ts
- test/page/runtimeLinkPanel.test.ts
- test/page/runtimePaletteActions.test.ts
- test/page/runtimeSaveEnds.test.ts
default_owner_email: gaetan@xeberon.net
---

## Done, Cmd/Ctrl+Enter or leaving the text box commits the edit

### Normative behavior

When a writer presses Done, presses Cmd/Ctrl+Enter in the text box, or moves the focus from the text
box outside the editor frame, Markdown OKF Studio SHALL save the final text of the open editor and
close it, sending nothing when the text equals the original and nothing was autosaved.

### Scenario S1 (nominal): Done with changes

- GIVEN an open editor whose text differs from the original
- WHEN the writer presses Done
- THEN one previewEditSave with final true and the typed text is posted, the status line reads "Saving Markdown…" and the editor waits for the render
- GIVEN an editor with typed text and an autosave timer still running
- WHEN the writer presses Done
- THEN the timer is cleared and the final save carries the latest text

### Scenario S2 (refusal): The host refuses the final save

- GIVEN an editor that posted its final save
- WHEN the host refuses the save and its error arrives
- THEN the status line shows the error instead of "Saving Markdown…"

### Scenario S3 (nominal): Cmd or Ctrl with Enter

| Input | Outcome |
| --- | --- |
| Ctrl+Enter in the text box with typed text | The default action is prevented and the final save is posted |
| Cmd+Enter in the same editor | The same final save is posted |
| Plain Enter | The editor is not finished |

### Scenario S4 (nominal): Leaving the text box

| Input | Outcome |
| --- | --- |
| Click outside the frame, with typed text | One final save is posted and the autosave timer is cleared |
| The browser window loses the focus with no related target | The final save is posted as well |
| Cmd/Ctrl+F in the text box (the find field takes the focus, see SwRS-MDOKFSTUDIO-PREVIEW-041) | The final save carries the text typed before the key; the keys typed afterwards go to the find query |

### Scenario S5 (boundary): Moving the focus inside the editor or into a host dialog does not commit

| Input | Outcome |
| --- | --- |
| The focus moves from the text box to a palette button, the link panel or the figure form of the same editor | No final save is posted and the editor stays open |
| The text box blurs while a file picker opened by an image or document action is pending | No final save is posted until the dialog is answered |
| A request marked as a native dialog is pending | A dialog is reported as open, until the request is answered, times out or is cancelled |
| The dialog was answered, cancelled or timed out; or a list request is pending | No dialog is reported as open; a list request never carries the dialog mark |

### Scenario S6 (boundary): An editor whose text is unchanged closes without a save

| Input | Outcome |
| --- | --- |
| Done, leaving the text box or Ctrl+Enter on an editor opened and not changed | The editor closes and no previewEditSave and no previewEditCancel is posted (a close report may follow, see SwRS-MDOKFSTUDIO-EDIT-031) |
| Done on an insertion editor left empty | The editor closes and nothing is written |

### Scenario S7 (boundary): A second final save is refused while the first is in flight

| Input | Outcome |
| --- | --- |
| Done, Ctrl+Enter or leaving the text box while the final save of the same editor is in flight | No second final save is posted; the editor waits for the render of the first |

### Verification notes

- Method: test/page/runtimeBlockEditor.test.ts (`Done posts a final save and both buttons keep the textarea focused on press`: Done with changes; `Cmd+Enter and Ctrl+Enter finish the block editor like Done`: Cmd or Ctrl with Enter; `blur after typing posts one final save and clears the autosave timer`: leaving the text box; `Escape in an unchanged Markdown block editor closes it without a message`: unchanged editor, Escape only).
- Method: test/page/blockReq.requirements.test.ts (`the status line reads Saving Markdown… from the final save on, and shows an error that refuses it`: status line and refused save).
- Method: test/page/blockReq.requirements.test.ts (`Done, Ctrl+Enter and the blur post one final save while the first is in flight`: second final save refused).
- Method: test/page/runtimeBlockMoves.test.ts (`T28: Done on an untouched empty insertion closes without saving`: empty insertion). An unchanged existing block closed by Done, Ctrl+Enter or leaving the text box is tested by test/page/blockReq.requirements.test.ts (`Done, leaving the text box and Ctrl+Enter close an unchanged editor without a save or a cancel`).
- Method: test/page/runtimeLinkPanel.test.ts (the moves between the text box and the link panel do not save; a blur out of the frame saves once)
- Method: test/page/runtimeFindFromBlockEditor.test.ts (Cmd/Ctrl+F in the text box: the blur to the find field posts the final save of the text typed before the key; an unchanged editor closes on that blur without a save).
- Method: test/integration/realInput/blockKeys.ts (scenarioCtrlEnterCommit, screenshot block-editing/r02; scenarioParagraphBlurCommit, screenshot block-editing/r01).
- Method: test/page/runtimePaletteActions.test.ts (`T30: the editor stays open while the host's file dialog has the focus, and the answer is inserted`: host dialog; `T31: Done saves while the file dialog is still open, so the editor is never stuck`: Done during a pending dialog); the moves into the palette and the panels are tested by test/page/runtimeGridCardEditorBlur.test.ts (`grid card: a click on the palette keeps the text box focused, then a click outside saves`, and the mode select and popover cases), test/page/runtimeEditPalette.test.ts (`T25: a blur to nowhere while the page loses the focus commits the editor and says so in the trace`: focus into the palette), test/page/runtimePaletteActions.test.ts (`T32: focus moves inside the editor frame keep the editor open; leaving it saves`: figure form) and test/page/runtimeLinkPanel.test.ts (link panel).
- Method: test/page/modules/hostRequests.test.ts (a dialog request keeps the editor's blur suspended until it is answered, even on a timeout; a list request never suspends the blur: dialog state).
- Criteria: Done calls postBlockEditSave(true); both modifiers finish the editor and a plain Enter does not; exactly one final save per blur; frameContains(edit, relatedTarget) or an open dialog stops the commit; isDialogOpen is true while at least one pending request carries the dialog mark; edit.status.textContent is set before the message is posted; no previewEditSave and no previewEditCancel is posted for an unchanged editor.
- Intended behaviour: the row "The browser window loses the focus with no related target" of scenario S4 is intended, by owner decision of 2026-10-29; the reason is recorded in the Rationale and constraints of StRS-MDOKFSTUDIO-EDIT-004. The final save is the message previewEditSave with final true.

### Related requirements

- SwRS-MDOKFSTUDIO-EDIT-031: the host holds the open block edit and ends it when the block changes.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-004](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-004.md): A writer never loses text typed in a block editor
  - [StRS-MDOKFSTUDIO-EDIT-014](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-014.md): A writer picks labels, documents, citations and code languages
  - [StRS-MDOKFSTUDIO-EDIT-012](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-012.md): A writer edits a block with the palette in reach and the editor open
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-013](SwRS-MDOKFSTUDIO-EDIT-013.md): A source edit made for the preview is one undo step and renders once
  - [SwRS-MDOKFSTUDIO-EDIT-079](SwRS-MDOKFSTUDIO-EDIT-079.md): A palette control press keeps the focus, leaving the frame saves once
<!-- okf:links:end -->
