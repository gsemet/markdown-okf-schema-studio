---
type: StRS
id: StRS-MDOKFSTUDIO-EDIT-015
uuid: 81906b3b-6930-49c4-a729-8cb3aa5ae697
title: A writer runs any palette command from an accessible slash menu
description: When a writer types a slash at the start of a line or after a space
  in a block text box, or in a table cell editor, the Studio SHALL open a menu
  of the commands of the palette for the current mode, narrow them as the writer
  types, run the chosen command from the keyboard or the mouse, and keep the
  menu visible next to the caret inside the pane and announced to assistive
  technology.
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: approved
status: stable
approved_by: gaetan@xeberon.net
approved_at: '2026-12-16T12:00:00+01:00'
verified:
  by: human:gaetan@xeberon.net
  at: '2026-12-16T12:00:00+01:00'
origin: native
tier: StRS
derives_from: []
scenarios:
- id: S1
  title: Run a command from the slash menu
- id: S2
  title: Find a command by its alternative name
user_need: As a writer, I get a command menu from the slash without it getting
  in the way of ordinary text such as paths, URLs and code, type a few letters
  after the slash and press Enter to run a command without leaving the keyboard,
  see the menu where I type with a screen reader telling me what it offers, and
  in a table cell am offered only commands that can live in a cell.
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-080
- SwRS-MDOKFSTUDIO-EDIT-115
- SwRS-MDOKFSTUDIO-EDIT-116
- SwRS-MDOKFSTUDIO-EDIT-117
- SwRS-MDOKFSTUDIO-EDIT-118
- SwRS-MDOKFSTUDIO-EDIT-119
- SwRS-MDOKFSTUDIO-EDIT-120
- SwRS-MDOKFSTUDIO-EDIT-121
- SwRS-MDOKFSTUDIO-EDIT-128
default_owner_email: gaetan@xeberon.net
---

## A writer runs any palette command from an accessible slash menu

### Normative behavior

When a writer types a slash at the start of a line or after a space in a block text box, or in a table cell editor, the Studio SHALL open a menu of the commands of the palette for the current mode, narrow them as the writer types, run the chosen command from the keyboard or the mouse, and keep the menu visible next to the caret inside the pane and announced to assistive technology.

### Preserved stakeholder intent

Writers expect the slash menu to appear only where they mean a command, and not for a slash inside a word, an address, code or a paste.

As a writer, I get a command menu from the slash without it getting in the way of ordinary text such as paths, URLs and code, type a few letters after the slash and press Enter to run a command without leaving the keyboard, see the menu where I type with a screen reader telling me what it offers, and in a table cell am offered only commands that can live in a cell.

### Rationale and constraints

- A slash followed by a space, or a second slash, ends the command and stays plain text.
- The menu closes when the writer leaves the text, moves the caret out of the command or presses Escape; the typed text stays.
- Commands can be found by their name or by short alternative names.
- A loose match never swallows the Enter or Tab key the writer meant as text.
- A command is run as its palette button is, in one undoable step.
- In forced-colours mode the highlighted command stays readable.
- The cell menu lists only the commands that make sense in a table cell and follows the palette mode like the block menu does.

### Use case diagram

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: a slash at the start of a line or after a space
    Closed --> Closed: a slash inside a word
    Open --> Filtered: the writer types, matched by alias or label
    Filtered --> Open: the writer erases the filter
    Open --> Closed: Enter, Tab or a click runs the command in one edit
    Filtered --> Closed: Enter, Tab or a click runs the command in one edit
    Open --> Closed: Escape or the caret leaves, the text is kept
    Filtered --> Closed: Escape or the caret leaves, the text is kept
```

A command is one edit, and Escape leaves the text as it is.

### Main paths

#### Path S1: Run a command from the slash menu

1. A block text box is open in edit mode
   - SwRS-MDOKFSTUDIO-EDIT-115: the writer types a slash at the start of a line or after whitespace and the slash menu opens
   - Option SwRS-MDOKFSTUDIO-EDIT-115 (refusal): a slash inside a word or an address does not open the menu
2. The slash menu lists the commands of the mode
   - SwRS-MDOKFSTUDIO-EDIT-117: the writer types a query and the list narrows, best matches first
   - Option SwRS-MDOKFSTUDIO-EDIT-116 (refusal): a query that matches nothing
3. The list is narrowed to the query
   - SwRS-MDOKFSTUDIO-EDIT-118: the writer presses Enter or Tab and the lit command runs in one edit
   - Option SwRS-MDOKFSTUDIO-EDIT-118 (boundary): Escape closes the menu and keeps the typed text
4. The edit of the command is in the text

#### Path S2: Find a command by its alternative name

1. The slash menu lists the commands of the mode
   - SwRS-MDOKFSTUDIO-EDIT-121: the writer types an alternative name and the command that carries it is listed
   - Option SwRS-MDOKFSTUDIO-EDIT-121 (refusal): a command outside its mode or place is not listed
2. The command found by its alias is lit
   - SwRS-MDOKFSTUDIO-EDIT-118: the writer clicks it and it runs
3. The edit of the command is in the text

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-080](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-080.md): A palette action edits in one undo step or leaves the text unchanged and says why
  - [SwRS-MDOKFSTUDIO-EDIT-115](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-115.md): A slash opens the slash menu only where a command is meant
  - [SwRS-MDOKFSTUDIO-EDIT-116](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-116.md): The slash menu lists the palette commands of the mode and scope
  - [SwRS-MDOKFSTUDIO-EDIT-117](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-117.md): The slash query ranks matches and leaves loose matches to the text
  - [SwRS-MDOKFSTUDIO-EDIT-118](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-118.md): Keys and clicks drive the slash menu and run the lit command
  - [SwRS-MDOKFSTUDIO-EDIT-119](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-119.md): The slash menu is an announced listbox of text-only rows
  - [SwRS-MDOKFSTUDIO-EDIT-120](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-120.md): The slash menu stays next to the caret inside the viewport
  - [SwRS-MDOKFSTUDIO-EDIT-121](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-121.md): Slash commands have short alternative names
  - [SwRS-MDOKFSTUDIO-EDIT-128](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-128.md): Every syntax the preview renders can be inserted from the slash menu
<!-- okf:links:end -->
