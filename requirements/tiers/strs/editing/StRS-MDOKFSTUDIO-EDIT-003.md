---
type: StRS
id: StRS-MDOKFSTUDIO-EDIT-003
uuid: e58ac6b9-1ba7-416d-a350-258225946a5d
title: "A writer edits the raw Markdown of a block in a framed editor"
description: "When a writer clicks a rendered block in edit mode, Markdown OKF Studio
  SHALL open a framed editor on the raw Markdown of the block in its place, with the
  caret at the clicked word, the line range, the keys and Done and Cancel buttons,
  or on the include directive of the edited document for an included block."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: approved
status: stable
approved_by: gaetan@xeberon.net
approved_at: '2026-12-17T22:30:00+01:00'
verified:
  by: human:gaetan@xeberon.net
  at: '2026-12-17T22:30:00+01:00'
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Edit a block in place
user_need: "A writer needs to click a paragraph, heading, list, admonition, code block
  or image in the preview and edit its Markdown there, to see which lines of the file
  are edited and how to finish or abandon, and never to change an included file by
  accident, so that fixing a sentence takes one click."
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-002
- SwRS-MDOKFSTUDIO-EDIT-005
- SwRS-MDOKFSTUDIO-EDIT-006
- SwRS-MDOKFSTUDIO-EDIT-007
- SwRS-MDOKFSTUDIO-EDIT-008
- SwRS-MDOKFSTUDIO-EDIT-009
- SwRS-MDOKFSTUDIO-EDIT-019
- SwRS-MDOKFSTUDIO-EDIT-023
- SwRS-MDOKFSTUDIO-EDIT-039
- SwRS-MDOKFSTUDIO-EDIT-041
- SwRS-MDOKFSTUDIO-EDIT-043
- SwRS-MDOKFSTUDIO-EDIT-134
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/editing.test.ts
accepted_in_files:
- test/integration/realInput/editorWidgets.ts
---

## A writer edits the raw Markdown of a block in a framed editor

### Normative behavior

When a writer clicks a rendered block in edit mode, Markdown OKF Studio SHALL open a framed editor
on the raw Markdown of the block in its place, with the caret at the clicked word, the line range,
the keys and Done and Cancel buttons, or on the include directive of the edited document for an
included block.

### Preserved stakeholder intent

Writers expect to fix a sentence by clicking it, without switching to the text editor and finding
the line.

Writers expect included text to be shown but not changed from the including document.

Writers expect an inline editor to look like an editor: the raw text, a clear frame and the way out.

A writer needs to click a paragraph, heading, list, admonition, code block or image in the preview
and edit its Markdown there, to see which lines of the file are edited and how to finish or abandon,
and never to change an included file by accident, so that fixing a sentence takes one click.

### Rationale and constraints

- A click on a list item edits that item; a click on the list itself, outside its items, edits the whole list; a click on a comment chip, an open thread or a properties table cell keeps its own action.
- An outline shows which element a click would edit, and Enter or Space on a focused block does the same as a click.
- In reading mode the same click reveals the source line instead of editing.
- Included blocks are never selected, moved, copied, cut or pasted next to.
- The rendered block stays hidden while its editor is open and comes back when the editor closes.
- The text box has no spell check or auto-correction, grows with its text and uses a monospace font.
- The editor of the first block of a document stays clear of the floating toolbar.

### Use case diagram

Clicking a block in edit mode and editing its Markdown in place.

```mermaid
sequenceDiagram
    actor Writer
    participant Preview
    participant VSCode as VS Code
    participant File
    Writer->>Preview: clicks a rendered block in edit mode
    Preview-->>Writer: frame in place of the block, line range and keys
    Preview->>VSCode: open the lines of the block
    alt block from an included file
        VSCode->>File: reads the include directive of the edited document
    else block of the edited document
        VSCode->>File: reads the lines of the block
    end
    VSCode-->>Preview: raw Markdown of the block
    Preview-->>Writer: text box with the caret at the clicked word
    alt Done
        Writer->>Preview: Done
        Preview->>VSCode: save the text
    else Cancel
        Writer->>Preview: Cancel
        Preview-->>Writer: the rendered block comes back unchanged
    end
```

### Main paths

#### Path S1: Edit a block in place

1. Edit mode is on
   - SwRS-MDOKFSTUDIO-EDIT-005: the writer clicks a rendered block and its editor opens with the lines of the block
   - Option SwRS-MDOKFSTUDIO-EDIT-005 (refusal): in reading mode a click opens no editor
   - Option SwRS-MDOKFSTUDIO-EDIT-006 (nominal): hovering outlines the element a click would edit
   - Option SwRS-MDOKFSTUDIO-EDIT-007 (nominal): the caret is placed at the clicked word
   - Option SwRS-MDOKFSTUDIO-EDIT-134 (nominal): a click just above or below a horizontal rule opens its editor
2. The framed editor is open in place of the block
   - SwRS-MDOKFSTUDIO-EDIT-008: the host sends the source and the frame shows the text box, the line range and the keys, with Done and Cancel
3. The writer edits the raw Markdown of the block with Done and Cancel at hand

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-002](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-002.md): The Edit button turns edit mode on and off and tidies up on exit
  - [SwRS-MDOKFSTUDIO-EDIT-005](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-005.md): A click or Enter on a mapped block opens its editor
  - [SwRS-MDOKFSTUDIO-EDIT-006](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-006.md): The hover outline shows what a click would edit
  - [SwRS-MDOKFSTUDIO-EDIT-007](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-007.md): The editor opens with the caret at the clicked word
  - [SwRS-MDOKFSTUDIO-EDIT-008](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-008.md): The editor frame shows lines and keys, with Done and Cancel beside it
  - [SwRS-MDOKFSTUDIO-EDIT-009](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-009.md): One edit at a time: an open editor blocks competing actions
  - [SwRS-MDOKFSTUDIO-EDIT-019](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-019.md): An empty body offers one Start writing button
  - [SwRS-MDOKFSTUDIO-EDIT-023](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-023.md): An included block is refused by moves, clipboard edits and selection
  - [SwRS-MDOKFSTUDIO-EDIT-039](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-039.md): A late-opening editor leaves the focus in the field that took it
  - [SwRS-MDOKFSTUDIO-EDIT-041](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-041.md): A block editor in a card keeps the card wide enough for its text box
  - [SwRS-MDOKFSTUDIO-EDIT-043](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-043.md): A card title or option opens on its own line
  - [SwRS-MDOKFSTUDIO-EDIT-134](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-134.md): A click near a horizontal rule opens its editor
<!-- okf:links:end -->
