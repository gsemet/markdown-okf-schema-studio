---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-002
uuid: 0445da8e-ead8-4bcd-9f89-9f7980efa080
title: The Edit button turns edit mode on and off and tidies up on exit
description: When a writer clicks the Edit button of a preview, Markdown OKF
  Studio SHALL switch edit mode on or off, show the new state on the button,
  keep the reading layout unchanged, and on exit save the open block editor and
  clear the block selection, the hover outline and the label rename field.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-002
- StRS-MDOKFSTUDIO-EDIT-003
depends_on:
- SwRS-MDOKFSTUDIO-TRUST-001
- SwRS-MDOKFSTUDIO-WORK-027
scenarios:
- id: S1
  title: Edit mode turned on
- id: S2
  title: Edit mode turned off again
- id: S3
  title: Leaving edit mode with an open block editor
- id: S4
  title: Block editor still waiting for its source
- id: S5
  title: Leaving edit mode removes the edit state
- id: S6
  title: Nothing to tidy up
- id: S7
  title: Edit mode on keeps the reading layout
- id: S8
  title: Hover and click do not reflow
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/editMode.ts
tested_in_files:
- test/integration/realInput/editorWidgets.ts
- test/page/blockEditorInChromium.test.ts
- test/page/blockReq.requirements.test.ts
- test/page/runtimeBlockEditor.test.ts
- test/page/runtimeBlockSelection.test.ts
- test/page/runtimeEditModeScenarios.test.ts
- test/page/runtimePageControls.test.ts
default_owner_email: gaetan@xeberon.net
---

## The Edit button turns edit mode on and off and tidies up on exit

### Normative behavior

When a writer clicks the Edit button of a preview, Markdown OKF Studio SHALL switch edit mode on or
off, show the new state on the button, keep the reading layout unchanged, and on exit save the open
block editor and clear the block selection, the hover outline and the label rename field.

### Scenario S1 (nominal): Edit mode turned on

- GIVEN a preview in reading mode
- WHEN the writer clicks the Edit button
- THEN the page posts previewEditModeChanged with editMode true for the shown document and then turns edit mode on: the page element carries data-sphinx-preview-edit-mode on, the button carries data-edit-mode on and aria-pressed true, and its tooltip reads "Exit edit mode"

### Scenario S2 (nominal): Edit mode turned off again

- GIVEN a preview in edit mode
- WHEN the writer clicks the Edit button again
- THEN data-sphinx-preview-edit-mode and data-edit-mode are off, aria-pressed is false and the tooltip reads "Edit mode"

### Scenario S3 (nominal): Leaving edit mode with an open block editor

- GIVEN edit mode on and a block editor whose source is loaded and whose text was changed
- WHEN the writer clicks the Edit button
- THEN previewEditModeChanged with editMode false is posted first, then one final previewEditSave with the typed text, so the block save stays the last message, and the editor closes when the next render arrives

### Scenario S4 (boundary): Block editor still waiting for its source

- GIVEN edit mode on and a block editor that is still waiting for its source
- WHEN edit mode is turned off
- THEN the editor closes at once and no save and no cancel message is posted

### Scenario S5 (nominal): Leaving edit mode removes the edit state

| Given edit mode on and | When edit mode is turned off | Then |
| --- | --- | --- |
| two blocks selected | the writer clicks the Edit button | no block carries data-sphinx-preview-block-selected and the selection announcer is empty |
| the pointer over a list item, so the item is outlined (the list is outlined only when the pointer is on it outside its items) | the writer clicks the Edit button | the item no longer carries data-sphinx-preview-edit-hover |
| the rename field of an anchor icon open | the writer clicks the Edit button | the field is closed and no previewLabelRename message is posted |

### Scenario S6 (boundary): Nothing to tidy up

| Input | Outcome |
| --- | --- |
| Edit mode turned off with nothing selected | nothing changes and no selection status element is created |
| Edit mode turned off with no rename field open | nothing else changes in the page |
| Edit mode off and the pointer moves over a block | no element receives the hover outline |

### Scenario S7 (nominal): Edit mode on keeps the reading layout

- GIVEN a document with a wrapped paragraph in reading mode
- WHEN edit mode is turned on
- THEN the paragraph keeps its wrapping and hides the source line breaks; only the cursor, the hover outline and the insert points are added

### Scenario S8 (boundary): Hover and click do not reflow

- GIVEN edit mode on
- WHEN the pointer hovers a paragraph and the writer clicks it
- THEN no rendered paragraph shows its source line breaks and only the clicked block is replaced by its editor

### Verification notes

- Method: test/page/runtimeEditModeScenarios.test.ts (`the Edit button posts the new mode, then shows it on the page and on the button`: the message, aria-pressed and the tooltip in both states, and the post before the page changes; `leaving edit mode posts the mode, then one final save of the typed text, and closes on the next render`: previewEditModeChanged before the final save) and test/page/runtimePageControls.test.ts (`T38: toggling edit mode posts previewEditModeChanged` clicks the button twice and asserts the two messages). The aria-pressed value is also read by test/walks/editing.test.ts and test/integration/realInput/editorWidgets.ts.
- Method: test/integration/realInput/textEditing.ts (scenarioEscapeCancels keeps the typed text when edit mode is turned off: leaving edit mode with an open block editor; scenarioEditModeNoReflow, screenshot block-editing/r14: both reflow scenarios, plus the hover and click no-reflow step and the step that closes the preview and reopens it to see the preview start in preview mode; the hover and click step runs in the real window only, and test/walks/editing.test.ts closes and reopens the preview too). test/page/runtimeEditModeScenarios.test.ts covers the editor that is still waiting for its source.
- Method: test/page/runtimeBlockSelection.test.ts (`T39: a content patch and leaving edit mode clear the selection`: selection row of the tidy-up table).
- Method: test/page/runtimeBlockEditor.test.ts (`edit mode hover marks the list item that a click would edit` toggles edit mode with an outlined list item and checks both modes: hover outline row and the reading mode row of the nothing-to-tidy table).
- Method: test/page/blockReq.requirements.test.ts (`turning edit mode off closes the label rename field and posts no rename`: rename field row).
- Method: visual scenarios block-editing/v04 and block-editing/v17 click the Edit button; block-editing/v04 also checks that rendered paragraphs hide their source line breaks.
- Criteria: The edit mode attributes and the button state follow every click; the tooltip text is the one set in applyEditMode; the message carries documentId, revision, requestId and a boolean editMode and precedes any block save caused by leaving edit mode; a loaded editor produces exactly one final save and an editor without a loaded source produces no message; the selection model is inactive, no element is marked selected, data-sphinx-preview-edit-hover is absent and applyEditMode calls labelRename.close() before it applies the new state; the line count of a rendered paragraph is the same in both modes.

### Related requirements

- SwRS-MDOKFSTUDIO-TRUST-001: the Edit button is enabled whatever the trust
- SwRS-MDOKFSTUDIO-WORK-027: the edit mode choice is stored for the workspace
- SwRS-MDOKFSTUDIO-EDIT-042: the accepted shape of previewEditModeChanged
- SwRS-MDOKFSTUDIO-FM-028: closing of a frontmatter field editor
- SwRS-MDOKFSTUDIO-MYST-011: the label rename field itself

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-002](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-002.md): A writer switches edit mode and keeps it through a reload
  - [StRS-MDOKFSTUDIO-EDIT-003](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-003.md): A writer edits the raw Markdown of a block in a framed editor
- Depends on:
  - [SwRS-MDOKFSTUDIO-TRUST-001](../trust/SwRS-MDOKFSTUDIO-TRUST-001.md): A document stays editable in any workspace; only its reads narrow
  - [SwRS-MDOKFSTUDIO-WORK-027](../workspace/SwRS-MDOKFSTUDIO-WORK-027.md): A view choice made on the page is stored for the workspace
<!-- okf:links:end -->
