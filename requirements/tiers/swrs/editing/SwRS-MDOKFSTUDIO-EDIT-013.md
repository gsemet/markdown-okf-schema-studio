---
type: SwRS
id: SwRS-MDOKFSTUDIO-EDIT-013
uuid: 61723f67-df7b-45b5-a403-80d1dfe74820
title: A source edit made for the preview is one undo step and renders once
description: When a source edit is written for the preview, the host SHALL make
  it one undo step, except that with no text editor showing the document each
  write of a block editor session is its own step, refresh the preview once for
  it, and report an edit that VS Code does not apply or rejects with its reason.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: SwRS
derives_from:
- StRS-MDOKFSTUDIO-EDIT-009
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-009
scenarios:
- id: S1
  title: One undo step per edit kind
- id: S2
  title: Cancelled session
- id: S3
  title: No visible text editor
- id: S4
  title: One render after the final save
- id: S5
  title: Nothing applied
- id: S6
  title: An edit that VS Code does not apply or rejects
- id: S7
  title: A block that changed under the host
- id: S8
  title: A block that did not change
annotation_exemption: false
exemption_reason:
derived_by: []
implemented_in_files:
- src/session/features/blockEdits.ts
- src/session/features/frontmatter.ts
- src/session/features/sourceEdits.ts
tested_in_files:
- test/host-vscode/documents.test.ts
- test/host/fmtableReq.requirements.test.ts
- test/integration/blockClipboard.test.ts
- test/integration/blockMove.test.ts
- test/integration/checkboxToggle.test.ts
- test/integration/previewEditing.test.ts
- test/page/runtimeFrontmatterSaveEnds.test.ts
- test/session/blockReq.requirements.test.ts
- test/session/radioChoice.test.ts
- test/session/renderReq.labelRename.requirements.test.ts
- test/session/reviewReqThreads.requirements.test.ts
default_owner_email: gaetan@xeberon.net
supersedes: []
---

## A source edit made for the preview is one undo step and renders once

### Normative behavior

When a source edit is written for the preview, the host SHALL make it one undo step, except that with
no text editor showing the document each write of a block editor session is its own step, refresh the
preview once for it, and report an edit that VS Code does not apply or rejects with its reason.

### Scenario S1 (nominal): One undo step per edit kind

| Edit kind | How it is written | One Undo restores |
| --- | --- | --- |
| Text of a block editor session (several autosaves and the final save) | Edits in the text editor that shows the document, with an undo stop before the first and none between them | The block as it was before the session |
| Block move | Own undo stops in the text editor that shows the document | The previous order of the blocks |
| Block cut | Own undo stops in the text editor that shows the document | The blocks that were cut |
| Block paste | Own undo stops in the text editor that shows the document | The document before the paste |
| Checkbox toggle | Own undo stops in the text editor that shows the document | The original source |
| Reply to an inline thread | Own undo stops in the text editor that shows the document | The document as before the reply |
| Delete of an inline thread | Own undo stops in the text editor that shows the document | The thread is back |
| Frontmatter save (value save, add, rename, remove) | Exactly one text edit passed to the document | The document to its text before the save |
| Label rename | Own undo stops in the text editor that shows the document | The document before the rename |

### Scenario S2 (nominal): Cancelled session

- GIVEN an autosaved block edit that was cancelled
- WHEN the host restores the original text
- THEN the restore is itself an ordinary edit

### Scenario S3 (nominal): No visible text editor

- GIVEN a document shown only in the preview, with no text editor showing it
- WHEN a move, a cut, a paste or a checkbox toggle is applied
- THEN the edit is applied as a workspace edit, one undoable step, with no undo stops of its own
- AND each autosave and the final save of a block editor session is a workspace edit too, so each is an undo step of its own
- AND with a text editor showing the document, a write of a block editor session that it does not apply or rejects while the document is unchanged (the editor was hidden meanwhile) is written as a workspace edit

### Scenario S4 (nominal): One render after the final save

- GIVEN a block edit whose autosave changed the document and a final save with the same text
- WHEN the final save completes
- THEN the preview is refreshed once, with the pin of the save

### Scenario S5 (boundary): Nothing applied

- GIVEN a held edit for which no autosave changed the document
- WHEN its final save carries the original text
- THEN no render is started

### Scenario S6 (refusal): An edit that VS Code does not apply or rejects

| Edit kind | VS Code does not apply the edit | VS Code rejects the edit or a clipboard access fails | Held edit |
| --- | --- | --- | --- |
| Block save (autosave or final save) | The editor shows "VS Code could not apply the Markdown edit." and the final request is reset | The editor shows the text of the error | Kept for a new save |
| Block move | Answer ok false with "VS Code could not apply the move." | Answer ok false with the text of the error | None |
| Block cut | Answer ok false with "VS Code could not apply the cut." | Answer ok false with the text of the error | None |
| Block paste | Answer ok false with "VS Code could not apply the paste." | Answer ok false with the text of the error | None |
| Block copy | Not applicable, nothing is written | A failing clipboard write answers ok false with the text of the error | None |
| Checkbox toggle | Answer with the error "VS Code could not apply the checkbox edit." | Answer with the text of the error | None |
| Label rename | Answer ok false with "VS Code could not apply the rename." | Answer ok false with the text of the error | None |
| Reply or delete of an inline thread | Answer ok false with "VS Code could not apply the change." | Answer ok false with the message of the error | None |
| Frontmatter save | Answer "VS Code could not apply the frontmatter edit." | Answer with the error message text | The document stays unchanged and the editor stays open with the message |

### Scenario S7 (refusal): A block that changed under the host

- GIVEN an autosave to write and a block whose text was changed in the document meanwhile
- WHEN the host is about to write
- THEN the editor shows "The source block changed while it was being edited." and the lock is released while the editor stays open

### Scenario S8 (boundary): A block that did not change

- GIVEN the block still equals the last written text
- WHEN the host writes
- THEN the replacement is applied

### Verification notes

- Method: test/integration/realInput/textEditing.ts, scenario scenarioTypingUndoGrouping (screenshot block-editing/r06; checks the typed session row, one undo restored, also after two autosaves of a CRLF document), run with the document shown in a text editor next to the preview. With no text editor showing the document, such as in the Open With editor, each write is a plain edit that VS Code keeps as a step of its own: test/host-vscode/documents.test.ts checks that such a write goes through a workspace edit, and no test in a real window checks the steps VS Code keeps
- Method: test/integration/previewEditing.test.ts (a save during an edit does not render until the edit ends; checks the autosaved-then-Done render once); test/session/blockReq.requirements.test.ts (`a final save of the original text starts no render when no autosave changed the document`: the "Nothing applied" boundary)
- Method: test/integration/blockMove.test.ts (move row: one swap, down then up, one undo) and test/integration/blockClipboard.test.ts (cut and paste rows: runUndo, one cut and one paste are one step each); both need an unlocked screen
- Method: test/integration/checkboxToggle.test.ts (checkbox row, one undo restores the source, real window); the path with no visible editor goes through a workspace edit in test/host-vscode/documents.test.ts (`an own undo step without a visible editor, and a plain edit, go through a workspace edit`) and is not run in a real window
- Method: test/build/checkboxToggleRenderWait.test.ts holds the render wait of that real-window step: before each frame lookup the step waits until the page has reported ready for the host's current render (30 s for the first render, 10 s for the later ones). The step has failed in two ways before that wait: it hung for 180 s in its frame lookup, whose Playwright calls are each bounded since (which call never returned is not known), and in CI run 47280337900 the page had not started its runtime 10 s after the host's render was ready. Why that page loaded slowly is not known
- Method: test/integration/inlineThread.test.ts (reply and delete rows: runUndo, "one undo should remove the reply" and "one undo should restore the thread"; needs a focused window and is skipped on a locked screen); the failure answers of the finish handler are tested by test/session/reviewReqThreads.requirements.test.ts (`a thread reply or delete is its own undo step; a refused or rejected edit is answered with its reason`)
- Method: test/host/fmtableReq.requirements.test.ts (frontmatter row: a value save, an add, a rename and a remove are each one text edit; a frontmatter save that VS Code does not apply is answered with a message and a thrown error gives its text); the Undo step itself is untested, it needs a real VS Code window
- Method: test/session/blockReq.requirements.test.ts (failure table rows for block save, move, cut, paste and copy: `an edit that VS Code does not apply or rejects is reported and the final request is reset`, `a move that VS Code does not apply or rejects is answered with ok false`, `a cut or paste that VS Code does not apply, and a failing clipboard, are answered with ok false`; the block that changed under the host: `a block that changed in the document under the host is reported and the lock is released`)
- Method: test/session/blockReq.requirements.test.ts (`a cancelled session that autosaved restores the original text as an ordinary edit`: Cancelled session) and test/host-vscode/documents.test.ts (`an own undo step without a visible editor, and a plain edit, go through a workspace edit`: No visible text editor).
- Method: test/session/radioChoice.test.ts (`the host refuses a checkbox toggle whose marker is gone, that races an open editor, or that VS Code cannot apply`: checkbox failure); test/session/renderReq.labelRename.requirements.test.ts (`a label rename is its own undo step; a refused or rejected edit is answered with its reason`: label rename failure and undo step); test/integration/labelRename.test.ts (one undo restores the label, real window)
- Method: test/session/blockReq.requirements.test.ts (`the writes of one block editor session ask for one undo step, which a cancel or another edit ends`) and test/host-vscode/documents.test.ts (`the writes of one undo step open it once through the visible editor, then join it`)
- Method: test/host-vscode/documents.test.ts (`a write of an undo step the editor does not apply is a workspace edit, while the document is unchanged`); no test in a real window hides the editor during a write
- Criteria: applyEdits is called for block text edits with undoGroup "start" on the first write of a session, on a cancel's restore and on a write after another change of the document, and "join" otherwise (editor.edit with an undo stop before a "start" only and none after), and with ownUndoStep true for a move, a cut, a paste, a checkbox toggle, a label rename and a thread change (editor.edit with undo stops before and after); completeActiveBlockEdit refreshes only when hasAppliedEdit is true and the document revision differs from the stage; every failure branch posts the reason of the table, finalRequested is false after a failed block save and releaseHostEditKeepingEditor runs after the changed-under-host error

### Related requirements

- SwRS-MDOKFSTUDIO-EDIT-009: the edit lock that is released when a block changed under the host
- SwRS-MDOKFSTUDIO-TRUST-003: the host handles the write requests of every preview
- SwRS-MDOKFSTUDIO-TRUST-013: a stale write request is answered before any edit is written

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derives from:
  - [StRS-MDOKFSTUDIO-EDIT-009](../../strs/editing/StRS-MDOKFSTUDIO-EDIT-009.md): A writer's preview edits land exactly or are refused with a reason
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-009](SwRS-MDOKFSTUDIO-EDIT-009.md): One edit at a time: an open editor blocks competing actions
<!-- okf:links:end -->
