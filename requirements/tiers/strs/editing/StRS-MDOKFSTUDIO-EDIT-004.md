---
type: StRS
id: StRS-MDOKFSTUDIO-EDIT-004
uuid: d99196e1-1961-40f8-8615-1af198db156d
title: "A writer never loses text typed in a block editor"
description: "While a writer types in a block editor, Markdown OKF Studio SHALL save
  the text shortly after the last keystroke, keep the editor, text and caret whatever
  else changes, keep the text on Done, Ctrl or Cmd+Enter or leaving, restore the block
  on Cancel or Escape, and save and close every open editor before the preview switches
  document."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Type, then finish
- id: S2
  title: Leave while typing
user_need: "A writer needs the text typed in the preview saved to the Markdown file
  as it is typed, kept or dropped with one clear action, and saved first when leaving
  the block, the file or the window, so that no last words are lost."
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-010
- SwRS-MDOKFSTUDIO-EDIT-011
- SwRS-MDOKFSTUDIO-EDIT-012
- SwRS-MDOKFSTUDIO-EDIT-031
- SwRS-MDOKFSTUDIO-EDIT-032
- SwRS-MDOKFSTUDIO-EDIT-033
- SwRS-MDOKFSTUDIO-EDIT-034
- SwRS-MDOKFSTUDIO-EDIT-035
- SwRS-MDOKFSTUDIO-EDIT-040
- SwRS-MDOKFSTUDIO-EDIT-046
- SwRS-MDOKFSTUDIO-EDIT-053
- SwRS-MDOKFSTUDIO-EDIT-135
- SwRS-MDOKFSTUDIO-TRUST-003
- SwRS-MDOKFSTUDIO-TRUST-012
- SwRS-MDOKFSTUDIO-TRUST-013
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-009
- SwRS-MDOKFSTUDIO-EDIT-013
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/editing.test.ts
accepted_in_files:
- test/integration/realInput/blockKeys.ts
- test/integration/realInput/flushBeforeNavigate.ts
---

## A writer never loses text typed in a block editor

### Normative behavior

While a writer types in a block editor, Markdown OKF Studio SHALL save the text shortly after the
last keystroke, keep the editor, text and caret whatever else changes, keep the text on Done, Ctrl
or Cmd+Enter or leaving, restore the block on Cancel or Escape, and save and close every open editor
before the preview switches document.

### Preserved stakeholder intent

Writers expect typing in the preview to be as safe as typing in the text editor.

Writers expect one clear way to keep an edit and one to drop it, with no stray changes left in the
file.

Writers expect the preview to stay still while they type, and to be told when a change elsewhere in
the file overlaps their block.

Writers expect navigation never to throw away their last words, and expect the page not to jump
while they edit.

A writer needs the text typed in the preview saved to the Markdown file as it is typed, kept or
dropped with one clear action, and saved first when leaving the block, the file or the window, so
that no last words are lost.

### Rationale and constraints

- The text is saved after a short pause in typing, and only what changed is written.
- The preview does not render again while the editor is open.
- Moving the focus into the palette, the link panel, the figure form or a native dialog is not leaving the editor.
- An editor whose text is unchanged closes without a message.
- Changes to the preview wait until the editor closes, then the newest one is shown; the Refresh command forces one refresh over an open editor.
- A change elsewhere in the file before the block moves the edit with it; a change inside the block ends the edit with an error and keeps the text.
- The page also sends a pending autosave at once when the window is hidden or closed.
- A save refused during the switch shows a warning that names the block and says the text was not saved; the open editors are saved before the page hides or leaves the document (see SwRS-MDOKFSTUDIO-EDIT-033).
- Opening the editor with its edition palette does not move the text the writer clicked, and closing it does not move the page.
- After a save the edited block is shown at the same place on the screen.
- Once Done was pressed, Cancel or Escape closes the editor while the save completes; if that save cannot be written, the typed text comes back in the editor, or is offered to copy.
- Owner decision (2026-10-29): when the whole window loses the focus (the writer switches to another application), the open editor commits and closes, by design. The window blur with no related target is intended behaviour, not a defect: the edit is saved, never lost, and the writer comes back to the rendered block (see SwRS-MDOKFSTUDIO-EDIT-011).

### Use case diagram

Typing in a block editor, then finishing or leaving the document.

```mermaid
sequenceDiagram
    actor Writer
    participant Preview
    participant VSCode as VS Code
    participant File
    Writer->>Preview: types in a block editor
    Preview->>VSCode: 400 ms after the last keystroke, smallest replacement
    VSCode->>File: autosave of the typed text
    alt save refused
        VSCode-->>Preview: reason
        Preview-->>Writer: typed text kept, reason shown
    end
    Writer->>Preview: Done, Cmd or Ctrl+Enter, or leaves the text box
    Preview->>VSCode: final save
    VSCode->>File: final text
    VSCode-->>Preview: one render after the final save
    Writer->>Preview: follows a link, Back or opens another document
    Preview->>VSCode: typed text saved first
```

### Main paths

#### Path S1: Type, then finish

1. A block editor is open
   - SwRS-MDOKFSTUDIO-EDIT-010: 400 milliseconds after the last keystroke the text is autosaved as the smallest single replacement
   - Option SwRS-MDOKFSTUDIO-EDIT-010 (boundary): an autosave of unchanged text sends nothing
   - Option SwRS-MDOKFSTUDIO-EDIT-032 (nominal): a render that arrives while the editor is open waits
   - Option SwRS-MDOKFSTUDIO-EDIT-034 (refusal): a refused save keeps the typed text and says why
   - Option SwRS-MDOKFSTUDIO-EDIT-135 (refusal): a change to the open block outside the preview ends the edit and keeps the typed text
2. The typed text is in the document
   - SwRS-MDOKFSTUDIO-EDIT-011: Done, Cmd or Ctrl+Enter, or leaving the text box commits the edit
   - Option SwRS-MDOKFSTUDIO-EDIT-011 (refusal): the host refuses the final save
   - Option SwRS-MDOKFSTUDIO-EDIT-012 (nominal): Cancel or Escape restores the saved text, or closes the editor during a final save
   - Option SwRS-MDOKFSTUDIO-EDIT-053 (boundary): every final save ends in a closed editor or an error that gives the text back
3. The final text is saved
   - SwRS-MDOKFSTUDIO-EDIT-013: the preview renders once after the final save
4. The preview shows the saved block once

#### Path S2: Leave while typing

1. A block editor is open
   - SwRS-MDOKFSTUDIO-EDIT-033: a followed link, Back or another document saves the typed text first
2. The typed text is saved before the page leaves the document

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-010](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-010.md): Typing is autosaved as the smallest single replacement
  - [SwRS-MDOKFSTUDIO-EDIT-011](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-011.md): Done, Cmd/Ctrl+Enter or leaving the text box commits the edit
  - [SwRS-MDOKFSTUDIO-EDIT-012](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-012.md): Cancel and Escape close the editor and restore the saved text
  - [SwRS-MDOKFSTUDIO-EDIT-031](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-031.md): The host holds an open block edit until its final save or close
  - [SwRS-MDOKFSTUDIO-EDIT-032](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-032.md): Page updates wait while an inline editor is open
  - [SwRS-MDOKFSTUDIO-EDIT-033](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-033.md): Open editors are saved before the page hides or leaves the document
  - [SwRS-MDOKFSTUDIO-EDIT-034](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-034.md): A refused open or save keeps the typed text and says why
  - [SwRS-MDOKFSTUDIO-EDIT-035](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-035.md): Opening, saving and closing an editor keep the reading position
  - [SwRS-MDOKFSTUDIO-EDIT-040](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-040.md): The host refuses a block edit whose first line is blank
  - [SwRS-MDOKFSTUDIO-EDIT-046](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-046.md): A block editor left without a change closes and writes nothing
  - [SwRS-MDOKFSTUDIO-EDIT-053](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-053.md): Every final save of a block or cell editor ends
  - [SwRS-MDOKFSTUDIO-EDIT-135](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-135.md): A change to an open block outside the preview ends its edit
  - [SwRS-MDOKFSTUDIO-TRUST-003](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-003.md): The host handles page messages the same whatever the trust
  - [SwRS-MDOKFSTUDIO-TRUST-012](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-012.md): The page accepts only registered host messages for its render
  - [SwRS-MDOKFSTUDIO-TRUST-013](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-013.md): A page message reaches its handler only if the gate of its type passes
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-009](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-009.md): One edit at a time: an open editor blocks competing actions
  - [SwRS-MDOKFSTUDIO-EDIT-013](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-013.md): A source edit made for the preview is one undo step and renders once
<!-- okf:links:end -->
