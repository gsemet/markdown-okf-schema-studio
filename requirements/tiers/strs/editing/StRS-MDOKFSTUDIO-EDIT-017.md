---
type: StRS
id: StRS-MDOKFSTUDIO-EDIT-017
uuid: b2f3a5ed-152a-401e-8459-4f1ff52b6071
title: "A writer formats text with buttons and shortcuts"
description: "When a writer edits a block in edit mode, Markdown OKF Studio SHALL
  offer palette buttons, slash commands and keyboard shortcuts that format the text
  at the selection or the caret, each in one undoable step saved with the other text
  of that editor, or leave the text unchanged and say why when the action cannot apply."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-072
scenarios:
- id: S1
  title: Bold a word, then take it back
user_need: "A writer needs to format text from buttons, slash commands or keyboard
  shortcuts without typing the syntax and to take any such edit back with a single
  undo, so that no half-written markup is ever left."
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-073
- SwRS-MDOKFSTUDIO-EDIT-074
- SwRS-MDOKFSTUDIO-EDIT-080
- SwRS-MDOKFSTUDIO-EDIT-081
- SwRS-MDOKFSTUDIO-EDIT-082
- SwRS-MDOKFSTUDIO-EDIT-088
- SwRS-MDOKFSTUDIO-EDIT-123
- SwRS-MDOKFSTUDIO-EDIT-129
- SwRS-MDOKFSTUDIO-EDIT-130
- SwRS-MDOKFSTUDIO-EDIT-133
supersedes: []
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/editing-palette.test.ts
accepted_in_files:
- test/integration/acceptance/palette-slash.acceptance.ts
---

## A writer formats text with buttons and shortcuts

### Normative behavior

When a writer edits a block in edit mode, Markdown OKF Studio SHALL offer palette buttons, slash
commands and keyboard shortcuts that format the text at the selection or the caret, each in one
undoable step saved with the other text of that editor, or leave the text unchanged and say why when
the action cannot apply.

### Preserved stakeholder intent

Writers expect formatting buttons to act on the selection like in any editor, and to be told why
when one cannot apply.

A writer needs to format text from buttons, slash commands or keyboard shortcuts without typing the
syntax and to take any such edit back with a single undo, so that no half-written markup is ever
left.

### Rationale and constraints

- The buttons act on the selection or at the caret of the block text box; they only change the text, the preview renders it afterwards.
- The same actions are reachable from the slash menu and, for a few of them, from keyboard shortcuts; the tooltip of a button shows its shortcut.
- An action that cannot apply, such as a selection that cuts into a marker, produces no edit and the writer is told why.
- A button, a slash command or a keyboard shortcut changes the text in one step that the undo key combination of the text box reverts; the edit is saved with the autosave of the editor like typing.
- The command key is Cmd on macOS and Ctrl elsewhere; the typed letter wins over the physical key, so other keyboard layouts keep their cut, copy and paste.
- Every button of the edit bar shows a tooltip with its title and shortcut.

### Use case diagram

```mermaid
sequenceDiagram
    actor Writer
    participant Palette as Palette, slash menu or shortcut
    participant Action as Formatting action
    participant Field as Text box
    Writer->>Palette: press a button, pick a command or type a shortcut
    Palette->>Action: run on the selection or the caret
    alt the action returns an edit
        Action->>Field: one native edit, saved by the autosave
        Writer->>Field: undo
        Field-->>Writer: the text is as it was
    else the action returns nothing
        Action-->>Writer: the text is unchanged and the status line gives the reason
    end
```

A formatting action is one undoable edit, or no edit with a reason.

### Main paths

#### Path S1: Bold a word, then take it back

1. A block text box is open in edit mode
   - SwRS-MDOKFSTUDIO-EDIT-072: the palette opens above the text box with the Palette buttons select and the buttons of the mode in registry order
2. The palette is shown above the text box
   - SwRS-MDOKFSTUDIO-EDIT-129: the writer presses Bold and the selection is wrapped in two asterisks
   - Option SwRS-MDOKFSTUDIO-EDIT-080 (refusal): an action that makes no edit leaves the text unchanged
3. The selection is wrapped in markers
   - SwRS-MDOKFSTUDIO-EDIT-080: the writer undoes and the edit is taken back in one step
4. The text is as it was before the button

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-073](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-073.md): Every edit bar button shows the slide-in tooltip
  - [SwRS-MDOKFSTUDIO-EDIT-074](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-074.md): The Table of contents action inserts a \[TOC\] marker
  - [SwRS-MDOKFSTUDIO-EDIT-080](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-080.md): A palette action edits in one undo step or leaves the text as is
  - [SwRS-MDOKFSTUDIO-EDIT-081](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-081.md): The Heading list sets the heading level of the touched lines
  - [SwRS-MDOKFSTUDIO-EDIT-082](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-082.md): Horizontal rule puts three dashes between blank lines
  - [SwRS-MDOKFSTUDIO-EDIT-088](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-088.md): Cmd or Ctrl with B, I, K or E runs Bold, Italic, Link or Inline code
  - [SwRS-MDOKFSTUDIO-EDIT-123](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-123.md): Cmd or Ctrl with slash toggles an HTML comment on the touched lines
  - [SwRS-MDOKFSTUDIO-EDIT-129](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-129.md): Inline marker buttons toggle their markers around the selection
  - [SwRS-MDOKFSTUDIO-EDIT-130](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-130.md): Line-prefix buttons toggle their prefix on the touched lines
  - [SwRS-MDOKFSTUDIO-EDIT-133](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-133.md): The Horizontal rule button is drawn as three dashes
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-072](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-072.md): The palette mode decides the button sets, in registry order
<!-- okf:links:end -->
