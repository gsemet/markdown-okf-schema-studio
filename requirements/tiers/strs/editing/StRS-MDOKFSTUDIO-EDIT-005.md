---
type: StRS
id: StRS-MDOKFSTUDIO-EDIT-005
uuid: 70a50477-2959-45c5-86f6-e2fcc373c201
title: "A writer types and moves between blocks with text editor keys"
description: "While a block editor has the focus, Markdown OKF Studio SHALL give the
  keys text editor behaviour, with lists that continue, Tab that indents, selections
  that wrap, Home and End that jump and undo that stays in the editor, and let an
  arrow key at the edge of the text save the block and open the neighbour block's
  editor."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Type a list
- id: S2
  title: Move on to the next block
user_need: "A writer needs to type Markdown in the block editor with keys that do
  what a text editor does, lists continue, Tab indents, selected text gets wrapped,
  Home and End jump and undo stays in the editor, and to keep writing in the next
  or previous block by pressing an arrow key at the edge of the text, so that no mouse
  is needed."
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-003
- SwRS-MDOKFSTUDIO-EDIT-004
- SwRS-MDOKFSTUDIO-EDIT-014
- SwRS-MDOKFSTUDIO-EDIT-015
- SwRS-MDOKFSTUDIO-EDIT-016
- SwRS-MDOKFSTUDIO-EDIT-038
- SwRS-MDOKFSTUDIO-EDIT-044
- SwRS-MDOKFSTUDIO-WORK-030
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/editing.test.ts
accepted_in_files:
- test/integration/realInput/blockKeys.ts
- test/integration/realInput/editorWidgets.ts
---

## A writer types and moves between blocks with text editor keys

### Normative behavior

While a block editor has the focus, Markdown OKF Studio SHALL give the keys text editor behaviour,
with lists that continue, Tab that indents, selections that wrap, Home and End that jump and undo
that stays in the editor, and let an arrow key at the edge of the text save the block and open the
neighbour block's editor.

### Preserved stakeholder intent

Writers expect the inline editor to be as comfortable as the text editor for the Markdown they write
every day.

Writers expect to walk through a document block by block with the keyboard.

A writer needs to type Markdown in the block editor with keys that do what a text editor does, lists
continue, Tab indents, selected text gets wrapped, Home and End jump and undo stays in the editor,
and to keep writing in the next or previous block by pressing an arrow key at the edge of the text,
so that no mouse is needed.

### Rationale and constraints

- Keys the editor handles do not also trigger a VS Code shortcut; keys it does not use, such as Ctrl+Tab, still reach VS Code.
- Ctrl or Cmd+A in a text box selects the text of that box only.
- Up and Down leave only from the first or last wrapped line; Left and Right leave at the very start or end.
- The properties table is skipped: its fields have their own editor.

### Use case diagram

A block editor keeps the writer in the flow of typing and moves on to the next block.

```mermaid
stateDiagram-v2
    [*] --> Editor: block editor open
    Editor --> Editor: Enter continues the list marker
    Editor --> Editor: marker key wraps a selection
    Editor --> Editor: ArrowDown with a modifier or a selection stays in the text box
    Editor --> NextEditor: ArrowDown on the last line, changed text saved
    NextEditor --> [*]: editor of the next block open, caret at its start
```

### Main paths

#### Path S1: Type a list

1. A block editor is open on a list
   - SwRS-MDOKFSTUDIO-EDIT-014: Enter continues the list marker
   - Option SwRS-MDOKFSTUDIO-EDIT-014 (boundary): Enter on an empty list item
   - Option SwRS-MDOKFSTUDIO-EDIT-015 (nominal): typing a marker key over a selection wraps it
   - Option SwRS-MDOKFSTUDIO-EDIT-003 (nominal): the VS Code key bindings of undo and redo run on the text box
2. The next item starts with its marker

#### Path S2: Move on to the next block

1. A block editor is open with the caret on its last line
   - SwRS-MDOKFSTUDIO-EDIT-016: ArrowDown saves a changed text and opens the editor of the next block with the caret at its start
   - Option SwRS-MDOKFSTUDIO-EDIT-016 (refusal): with a modifier or a selection the key stays with the text box
2. The editor of the next block is open with the caret at its start

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-003](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-003.md): Edit-mode text boxes follow the VS Code editing key bindings
  - [SwRS-MDOKFSTUDIO-EDIT-004](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-004.md): Arrow keys, Enter and Escape drive block editing without the mouse
  - [SwRS-MDOKFSTUDIO-EDIT-014](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-014.md): Tab, Shift+Tab and Enter indent and continue lists, quotes and fences
  - [SwRS-MDOKFSTUDIO-EDIT-015](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-015.md): Keys in the editor text box wrap, move the caret and undo natively
  - [SwRS-MDOKFSTUDIO-EDIT-016](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-016.md): Arrow keys at the edges open the previous or next block
  - [SwRS-MDOKFSTUDIO-EDIT-038](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-038.md): Right and Left move the block selection down and up the structure
  - [SwRS-MDOKFSTUDIO-EDIT-044](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-044.md): A one-line editor commits on Enter and ignores Tab
  - [SwRS-MDOKFSTUDIO-WORK-030](../../swrs/workspace/SwRS-MDOKFSTUDIO-WORK-030.md): The save key saves the previewed document
<!-- okf:links:end -->
