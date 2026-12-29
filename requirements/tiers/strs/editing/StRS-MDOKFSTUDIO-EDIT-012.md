---
type: StRS
id: StRS-MDOKFSTUDIO-EDIT-012
uuid: 0bfe6e3d-b330-4b85-b72e-6451154bdaae
title: "A writer edits a block with the palette in reach and the editor open"
description: "While a writer edits a block, Markdown OKF Studio SHALL keep the edition
  palette in reach next to the text box, show it and its menus with a short fade unless
  the writer prefers reduced motion, and keep the editor open with the focus in the
  text when a palette button is pressed or a picker opens."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Press a palette button and keep writing
- id: S2
  title: See the palette appear softly
user_need: "A writer needs to find the palette buttons of a long block without scrolling
  back to its top, to see menus appear calmly, and to click palette buttons and pickers
  without losing the place, so that the edit never ends by itself."
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-011
- SwRS-MDOKFSTUDIO-EDIT-077
- SwRS-MDOKFSTUDIO-EDIT-078
- SwRS-MDOKFSTUDIO-EDIT-079
- SwRS-MDOKFSTUDIO-EDIT-132
- SwRS-MDOKFSTUDIO-PREVIEW-010
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/editing-palette.test.ts
accepted_in_files:
- test/integration/acceptance/palette-slash.acceptance.ts
- test/integration/realInput/textEditing.ts
---

## A writer edits a block with the palette in reach and the editor open

### Normative behavior

While a writer edits a block, Markdown OKF Studio SHALL keep the edition palette in reach next to
the text box, show it and its menus with a short fade unless the writer prefers reduced motion, and
keep the editor open with the focus in the text when a palette button is pressed or a picker opens.

### Preserved stakeholder intent

Writers expect the palette to be there when they need it and never to end the edit by itself.

A writer needs to find the palette buttons of a long block without scrolling back to its top, to see
menus appear calmly, and to click palette buttons and pickers without losing the place, so that the
edit never ends by itself.

### Rationale and constraints

- The palette wraps onto several rows in a narrow pane instead of overflowing it.
- A palette that would fill a large part of a short pane stays in the flow of the page instead of sticking.
- The palette stays visible without covering the caret and without moving the text.
- Escape closes an open picker first and only then cancels the editor.
- A native file dialog opened by a button does not count as leaving the editor.
- The soft appearance is also given to the pickers and the slash menu; it is switched on by the first pointer or key press of the page and is part of the general preview motion, and none of the motion is shown if the system asks for less.
- The palette stays in reach also for a very tall text box and in a narrow pane.
- The editor saves only when the writer leaves it, not when a palette button is pressed or a picker opens.

### Use case diagram

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Editing: the writer opens a block editor
    Editing --> Editing: a palette button is pressed, the editor stays open
    Editing --> Editing: the native file dialog opens and closes, the editor stays open
    Editing --> Popover: a picker or the slash menu opens
    Popover --> Editing: Escape closes the popover only
    Editing --> Committed: Done, Cmd or Ctrl and Enter, or leaving the editor
    Editing --> Closed: Escape cancels the editor
    Committed --> Closed
```

Pressing a palette button or using the file dialog never commits the edit; only Done, the shortcut or leaving the editor does.

### Main paths

#### Path S1: Press a palette button and keep writing

1. A block text box is open in edit mode
   - SwRS-MDOKFSTUDIO-EDIT-077: the palette is a toolbar named Edition palette on top of the editor frame, and a small palette sticks over a tall editor
2. The palette is in view above the text box
   - SwRS-MDOKFSTUDIO-EDIT-079: the writer presses a palette control and the text box keeps the focus
   - Option SwRS-MDOKFSTUDIO-EDIT-078 (nominal): a popover opens inside the editor frame under its button, one at a time
3. The editor is open with the focus in the text
   - SwRS-MDOKFSTUDIO-EDIT-011: the writer presses Done, or Cmd/Ctrl+Enter, or leaves the text box, and the edit is committed
   - Option SwRS-MDOKFSTUDIO-EDIT-011 (boundary): an editor whose text is unchanged closes
4. The edit is saved and the editor is closed

#### Path S2: See the palette appear softly

1. A block text box is open in edit mode
   - SwRS-MDOKFSTUDIO-PREVIEW-010: the palette, its popovers and the slash menu appear with a soft fade
   - Option SwRS-MDOKFSTUDIO-PREVIEW-010 (refusal): when the reader prefers reduced motion, no preview motion is applied
2. The palette is shown

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-011](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-011.md): Done, Cmd/Ctrl+Enter or leaving the text box commits the edit
  - [SwRS-MDOKFSTUDIO-EDIT-077](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-077.md): The palette sits above the editor and sticks over a tall one
  - [SwRS-MDOKFSTUDIO-EDIT-078](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-078.md): A palette popover opens in the frame and closes on Escape or typing
  - [SwRS-MDOKFSTUDIO-EDIT-079](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-079.md): A palette control press keeps the focus, leaving the frame saves once
  - [SwRS-MDOKFSTUDIO-EDIT-132](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-132.md): The page does not follow an editor scroll caused by an edit
  - [SwRS-MDOKFSTUDIO-PREVIEW-010](../../swrs/preview/SwRS-MDOKFSTUDIO-PREVIEW-010.md): Soft appearance and colour transitions honour reduced motion
<!-- okf:links:end -->
