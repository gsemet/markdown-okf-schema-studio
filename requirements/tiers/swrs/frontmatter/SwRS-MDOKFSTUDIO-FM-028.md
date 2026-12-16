---
type: SwRS
id: SwRS-MDOKFSTUDIO-FM-028
uuid: 17d07e62-0a0e-42df-b4f2-29e27b4e11b2
title: A writer saves a changed value and cancels with Escape
description: "When a writer commits a field editor with Enter, with a checkbox change
  or by moving focus out of it, Markdown OKF Studio SHALL post a save only when the
  value differs from the original, and show the progress and the outcome of the save
  in the editor."
project: markdown-okf-schema-studio
scope: frontmatter
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-FM-005
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-009
- SwRS-MDOKFSTUDIO-EDIT-013
scenarios:
- id: S1
  title: A changed value is saved when the writer leaves the editor
- id: S2
  title: An unchanged value posts nothing
- id: S3
  title: A click on another field opens it after an unchanged editor closes
- id: S4
  title: A press that is not completed by its click
- id: S5
  title: Escape cancels a field editor
- id: S6
  title: Escape that does not cancel
- id: S7
  title: Turning edit mode off closes a field editor without saving
- id: S8
  title: A save in flight disables the editor and shows its status
- id: S9
  title: A refused field save stays visible in the editor
- id: S10
  title: Undo and redo keys act on the field text
- id: S11
  title: A save that changes no text closes the field editor with no message
- id: S12
  title: Every frontmatter save ends
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/page/features/editMode.ts
- src/page/features/frontmatterEditor.ts
- src/page/features/frontmatterValueEditor.ts
- src/page/features/pageInput.ts
- src/page/features/textControls.ts
- src/page/modules/fieldUndoKey.ts
- src/session/features/frontmatter.ts
tested_in_files:
- test/host-web/fieldUndoInChromium.test.ts
- test/host/fmtableReq.requirements.test.ts
- test/integration/fieldUndoKeys.test.ts
- test/integration/realInput/frontmatterFields.ts
- test/page/fmtableReqFrontmatter.requirements.test.ts
- test/page/hostDialogs.test.ts
- test/page/modules/commentCompose.test.ts
- test/page/modules/commentThreads.test.ts
- test/page/modules/findBar.test.ts
- test/page/modules/inlineThread.test.ts
- test/page/modules/labelRename.test.ts
- test/page/runtimeDetachedSaveEnds.test.ts
- test/page/runtimeEditorFlush.test.ts
- test/page/runtimeFrontmatterEditor.test.ts
- test/page/runtimeFrontmatterSaveEnds.test.ts
- test/visual/capture_frontmatter_click.py
- test/visual/frontmatterClickScenarios.ts
- test/visual/scenarioDefinitions2.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## A writer saves a changed value and cancels with Escape

### Normative behavior

When a writer commits a field editor with Enter, with a checkbox change or by moving focus out of it, Markdown OKF Studio SHALL post a save only when the value differs from the original, and show the progress and the outcome of the save in the editor.

### Scenario S1 (nominal): A changed value is saved when the writer leaves the editor

- GIVEN a text field editor whose value was changed
- WHEN the writer moves focus out of the editor
- THEN one previewFrontmatterSave is posted; focus moving to the editor's own field menu or to Set to null does not save

### Scenario S2 (boundary): An unchanged value posts nothing

- GIVEN a field editor whose value is unchanged
- WHEN the writer presses Enter or leaves the editor
- THEN the editor closes and nothing is posted

### Scenario S3 (nominal): A click on another field opens it after an unchanged editor closes

- GIVEN a field editor (value or key) whose value is unchanged, above other fields of the properties table
- WHEN the writer clicks the value or key cell of another field, and closing the editor on the press moves that cell before the button is released
- THEN the editor closes without a post and the clicked field's editor opens in the same click; a click on a field above the editor does the same

### Scenario S4 (refusal): A press that is not completed by its click

| Input | Outcome |
| --- | --- |
| A press on a field cell released outside it (the click target does not contain the pressed cell) without an editor open | Nothing opens |
| A click that no press on a field cell, made while an editor was open, started | Nothing opens |
| A press on a field cell with Shift, Ctrl, Alt or Cmd held, or with another button | It is not remembered; the click opens nothing from it |
| The writer clicks a field below an editor whose value was changed | The changed value is saved and no other editor opens in that click |

### Scenario S5 (nominal): Escape cancels a field editor

- GIVEN a field editor with typed text
- WHEN the writer presses Escape in the control, or in the field picker or a header cell of the properties section
- THEN the editor closes and nothing is posted

### Scenario S6 (refusal): Escape that does not cancel

| Input | Outcome |
| --- | --- |
| Escape outside the properties section | The editor stays open |
| Escape while the save of the editor is in flight | The editor stays open |

### Scenario S7 (boundary): Turning edit mode off closes a field editor without saving

- GIVEN a field editor with text typed and not saved
- WHEN the writer turns edit mode off
- THEN the editor closes (closeFrontmatterEditor is called), the cell shows the original value again and no save is posted; an open block editor with unsaved changes is saved instead, which is the difference with a field editor

### Scenario S8 (nominal): A save in flight disables the editor and shows its status

| Input | Outcome |
| --- | --- |
| Field editor whose changed value was committed, host has not answered | The controls are disabled and the status reads "Saving frontmatter…" |
| Key editor save posted | The status reads "Saving frontmatter key…" |
| Add field posted | The status reads "Adding frontmatter field..." |
| Remove field posted | The status reads "Removing frontmatter field..." |
| Host answers with saved true | The status reads "Saved. Refreshing preview…", and the re-rendered table then replaces the editor |
| Result carrying another editId | It is ignored and the status is unchanged |

### Scenario S9 (refusal): A refused field save stays visible in the editor

| Input | Outcome |
| --- | --- |
| Host answers the posted save with an error message | The message shows in the error state (red) in the editor, the controls are enabled and the editor stays open; Escape still closes it |
| The refusal arrives while the focus is on the page body or in the editor (the control was disabled during the save) | The focus returns to the control with the caret at the end; the list editor focuses its first item |
| The refusal arrives after the writer moved the focus to another control | The focus stays where the writer put it |
| The writer leaves the editor while it still holds the refused text | Nothing is posted again; the editor stays open with its message |
| The writer clicks another field's value or key cell (or presses Enter or Space on it) while the editor still holds the refused text | The refused editor closes without a save, the field shows its saved value, the refused text is discarded and the clicked field's editor opens in the same click |
| The writer changes the text after the refusal, then presses Enter or leaves the editor | The new text is saved once; a click on another field then saves it and opens no other editor in that click |
| Error result without text | The editor shows "The frontmatter edit could not be applied." |
| Result carrying another editId | It is ignored |

### Scenario S10 (nominal): Undo and redo keys act on the field text

| Input | Outcome |
| --- | --- |
| A value editor, including the raw YAML box, with typed text; the writer presses Cmd+Z (macOS) or Ctrl+Z, or Cmd+Shift+Z or Ctrl+Shift+Z or Ctrl+Y | The page cancels the key, stops it at the control and applies one native undo or redo to the field text (keepUndoInControl runs document.execCommand); the focus stays in the field, the editor stays open and the document is not undone |
| The same keys in a key editor, a list item, the "New field name" input, the custom key input, a text, number or date input | The same: one native undo or redo of the field text |
| Cmd+Y on macOS | The key stops at the control and no command runs |
| The same keys during an IME composition, or in a select | The key stops at the control and no command runs |
| The same keys in the comment and reply boxes, the label rename field, the picker search and the find and replace fields | The same rule: the page applies one native undo or redo to the field text and the document is not undone |

### Scenario S11 (boundary): A save that changes no text closes the field editor with no message

- GIVEN a field editor whose value differs from the opening text but whose save plan leaves the document text unchanged
- WHEN the writer leaves the editor
- THEN the host writes nothing and answers previewFrontmatterResult with saved and unchanged, and the page closes the field editor with no message

### Scenario S12 (nominal): Every frontmatter save ends

- GIVEN a frontmatter save of a value, a key or a field action
- WHEN the host handles it
- THEN it answers with a saved result that closes the editor, or an error the editor shows; no frontmatter editor stays on its saving status

### Verification notes

- Method: test/host-web/fieldUndoInChromium.test.ts (the embedded Studio in a real Chromium: Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z in the raw YAML field undo and redo its typing, the field keeps the focus and stays open, and the application hears no change, so the document's undo did not run).
- Method: test/page/runtimeFrontmatterEditor.test.ts (blur toward the field actions does not save; unchanged value; Escape cancels an unsaved value edit and Escape outside the properties section leaves it open; "Saving frontmatter…" status with disabled controls; "Saved. Refreshing preview…"; validation errors show an explicit error state and the other-editId result is ignored).
- Method: test/page/runtimeEditorFlush.test.ts (commit by Enter, change or leaving only when the value differs).
- Method: test/page/fmtableReqFrontmatter.requirements.test.ts (turning edit mode off closes a field editor without a save but saves a changed block editor; undo and redo keys stop at the control and run one native undo or redo in the raw YAML box, the value, the key and the list item editors and the free and custom key inputs); test/page/modules/findBar.test.ts, test/page/hostDialogs.test.ts, test/page/modules/commentCompose.test.ts, test/page/modules/commentThreads.test.ts, test/page/modules/inlineThread.test.ts and test/page/modules/labelRename.test.ts (the same rule in their fields).
- Method: test/page/runtimeFrontmatterEditor.test.ts (after a refused value save: the focus comes back to the control, Escape closes it, the unchanged refused text is not posted by a blur and a click on another field opens it, a corrected value is saved once by Enter or by the blur; a refused key save refocuses the key control and its blur posts nothing again).
- Method: test/integration/realInput/frontmatterFields.ts, marked in test/integration/realInput/markers.ts (scenario scenarioRefusedValueKeepsEditorUsable, real keyboard and mouse: a value the schema refuses, focus back in the input, Escape closes it, another field opens; a click on another field after the refusal opens it at once; the buffer is unchanged).
- Method: test/page/runtimeFrontmatterEditor.test.ts (QA271-07, CR 281: a click on the parent of the rows after a press on a field below an unchanged editor opens that field's value or key editor without a post; a changed editor saves once and opens nothing; a click without a press, a release outside the pressed cell and a replaced press open nothing).
- Method: test/integration/realInput/frontmatterFields.ts, scenarioRefusedValueKeepsEditorUsable part 3 (real mouse: an unchanged title editor open, one click on priority below it opens it although closing the title editor moved priority up by more than 20 px; the reverse click opens title; the buffer is unchanged); replay .agents/skills/markdown-studio-exploratory-qa-claude/scenarios/271-c4-1-click-field-below-open-editor-is-lost.json.
- Method: visual scenario frontmatter-editing/v09-click-field-below-open-editor-light-900 (test/visual/frontmatterClickScenarios.ts, check in test/visual/capture_frontmatter_click.py: light theme, edit mode, an unchanged title editor open, a real mouse press and release at one point on the priority value below it; priority moved up by more than 20 px and only the priority editor is open).
- Method: visual scenario frontmatter-editing/v02-edit-enum-value-dark-900 in test/visual/scenarioDefinitions2.ts (refused save shown in the editor).
- Method: test/page/runtimeFrontmatterSaveEnds.test.ts (the unchanged answer closes the editor) and test/host/fmtableReq.requirements.test.ts (the host answers unchanged and writes nothing).
- Criteria: receiveFrontmatterResult records the refused text and refocuses the control when the focus was lost; holdsRefusedText is true while the idle control holds that text; closeRefusedEditorFor closes such an editor for another cell; closeFrontmatterEditor is called without a save on edit mode off while the block editor path posts a final save; keepUndoInControl calls stopPropagation and preventDefault for Z and Y with Cmd or Ctrl and runs the execCommand undo or redo, except for Cmd+Y on macOS, an IME composition and a select, where it only stops the key; the properties click handler resolves a click whose target contains the cell pressed while an editor was open to that cell (a primary press without modifier, remembered by the capture mousedown listener of installPageInput and cleared by every click).
- Detail: Escape closes the editor without a post (scenarios S5 and S6).

### Known issues

- Known issue: leaving edit mode discards a typed but unsaved field value, while block editors save theirs.

### Related requirements

- SwRS-MDOKFSTUDIO-FM-027: the host checks that produce the refusal messages.
- SwRS-MDOKFSTUDIO-FM-034: the navigation flush that saves the open editor.

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-FM-005](../../strs/frontmatter/StRS-MDOKFSTUDIO-FM-005.md): A writer edits metadata values in place with fitting controls
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-009](../editing/SwRS-MDOKFSTUDIO-EDIT-009.md): One edit at a time: an open editor blocks other edits, opens and refreshes
  - [SwRS-MDOKFSTUDIO-EDIT-013](../editing/SwRS-MDOKFSTUDIO-EDIT-013.md): Every host source edit is one undo step, renders once and reports a failed apply
<!-- okf:links:end -->
