---
type: StRS
id: StRS-MDOKFSTUDIO-EDIT-019
uuid: 3c95cebe-0202-4d81-8168-cda6ed8701a1
title: "A writer inserts MyST constructs"
description: "When a writer works in the MyST or the Full palette mode, Markdown OKF
  Studio SHALL offer palette buttons and slash commands that write admonitions, definition
  lists, math, roles, labels, references, citations, figures, tabs and, in the Full
  mode, charts and diagrams into the block text at the selection, each in one undoable
  step, or change nothing and say why."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-080
scenarios:
- id: S1
  title: Wrap lines in an admonition
user_need: "A writer of Sphinx and MyST documents needs to insert an admonition, a
  definition list, a formula, a role, a figure or a tab set from a button or the slash
  menu without remembering the syntax, so that the insertion can be taken back with
  a single undo."
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-096
- SwRS-MDOKFSTUDIO-EDIT-097
- SwRS-MDOKFSTUDIO-EDIT-098
- SwRS-MDOKFSTUDIO-EDIT-099
- SwRS-MDOKFSTUDIO-EDIT-124
- SwRS-MDOKFSTUDIO-EDIT-125
- SwRS-MDOKFSTUDIO-EDIT-126
- SwRS-MDOKFSTUDIO-EDIT-127
- SwRS-MDOKFSTUDIO-EDIT-129
- SwRS-MDOKFSTUDIO-EDIT-131
supersedes: []
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/editing-palette.test.ts
accepted_in_files:
- test/integration/acceptance/palette-slash.acceptance.ts
---

## A writer inserts MyST constructs

### Normative behavior

When a writer works in the MyST or the Full palette mode, Markdown OKF Studio SHALL offer palette
buttons and slash commands that write admonitions, definition lists, math, roles, labels,
references, citations, figures, tabs and, in the Full mode, charts and diagrams into the block text
at the selection, each in one undoable step, or change nothing and say why.

### Preserved stakeholder intent

Writers of Sphinx and MyST documents expect to insert a directive or a role from a button without
remembering its syntax.

A writer of Sphinx and MyST documents needs to insert an admonition, a definition list, a formula, a
role, a figure or a tab set from a button or the slash menu without remembering the syntax, so that
the insertion can be taken back with a single undo.

### Rationale and constraints

- These buttons are offered from the MyST mode up; the GitHub buttons are listed there too, because the modes add up, and the Full mode adds the chart and diagram commands.
- Both the GitHub key button (HTML kbd element) and the MyST key button (kbd role) are offered in the MyST mode, and Markdown OKF Studio does not tell which of the two to prefer.
- A construct is written into the text of the block; the preview renders it afterwards.
- A selection that a role cannot hold, such as one with a backtick, produces no edit.
- Each insertion is one undoable edit, saved with the other text of that editor.

### Use case diagram

```mermaid
sequenceDiagram
    actor Writer
    participant Palette as Palette or slash menu
    participant Action as MyST action
    participant Field as Text box
    Writer->>Palette: press Admonition or type /admonition
    Palette-->>Writer: list of admonition types
    Writer->>Palette: choose a type
    Palette->>Action: run on the touched lines
    alt the type is known
        Action->>Field: wrap the lines in a colon fence, one edit
        Writer->>Field: undo
        Field-->>Writer: the text is as it was
    else the type is missing or unknown
        Action-->>Writer: the text is unchanged
    end
```

An admonition is one undoable edit around the touched lines.

### Main paths

#### Path S1: Wrap lines in an admonition

1. The palette is shown above the text box in the MyST mode
   - SwRS-MDOKFSTUDIO-EDIT-096: the writer presses Admonition and chooses a type, and the touched lines are wrapped in a colon fence of that type
   - Option SwRS-MDOKFSTUDIO-EDIT-096 (refusal): a missing or unknown type produces no edit
2. The lines are wrapped in a fence
   - SwRS-MDOKFSTUDIO-EDIT-080: the writer undoes and the edit is taken back in one step
3. The text is as it was before the button

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-096](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-096.md): The Admonition button wraps lines in a colon fence of a type
  - [SwRS-MDOKFSTUDIO-EDIT-097](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-097.md): The Definition list button adds a definition under the selection
  - [SwRS-MDOKFSTUDIO-EDIT-098](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-098.md): The Math button writes the selection as inline or display math
  - [SwRS-MDOKFSTUDIO-EDIT-099](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-099.md): The Label button writes a label line above the block
  - [SwRS-MDOKFSTUDIO-EDIT-124](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-124.md): The type list opens when the caret is on an alert or admonition type
  - [SwRS-MDOKFSTUDIO-EDIT-125](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-125.md): The Card form writes a MyST card after the paragraph
  - [SwRS-MDOKFSTUDIO-EDIT-126](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-126.md): The Grid form writes a MyST grid of cards after the paragraph
  - [SwRS-MDOKFSTUDIO-EDIT-127](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-127.md): The Code-block button edits a MyST code-block directive in a form
  - [SwRS-MDOKFSTUDIO-EDIT-129](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-129.md): Inline marker buttons toggle their markers around the selection
  - [SwRS-MDOKFSTUDIO-EDIT-131](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-131.md): Starter blocks insert a chart, a diagram or content tabs
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-080](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-080.md): A palette action edits in one undo step or leaves the text as is
<!-- okf:links:end -->
