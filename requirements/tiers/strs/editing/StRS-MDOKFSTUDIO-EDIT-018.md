---
type: StRS
id: StRS-MDOKFSTUDIO-EDIT-018
uuid: c348c55d-e58c-4ea7-8729-42d08abe4184
title: "A writer inserts GitHub Flavored Markdown constructs"
description: "When a writer works in the GitHub Flavored Markdown or a larger palette
  mode, Markdown OKF Studio SHALL offer palette buttons and slash commands that write
  alerts, task list boxes, collapsible sections, footnotes, keyboard keys and choice
  lists into the block text at the selection, each in one undoable step, or leave
  the text unchanged and say why."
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
  title: Insert an alert
user_need: "A writer of GitHub-style documents needs to insert an alert, a task list,
  a collapsible section or a footnote from a button without remembering the syntax,
  so that the insertion can be taken back with a single undo."
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-093
- SwRS-MDOKFSTUDIO-EDIT-094
- SwRS-MDOKFSTUDIO-EDIT-095
- SwRS-MDOKFSTUDIO-EDIT-124
- SwRS-MDOKFSTUDIO-EDIT-129
- SwRS-MDOKFSTUDIO-EDIT-130
supersedes: []
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/editing-palette.test.ts
accepted_in_files:
- test/integration/acceptance/palette-slash.acceptance.ts
---

## A writer inserts GitHub Flavored Markdown constructs

### Normative behavior

When a writer works in the GitHub Flavored Markdown or a larger palette mode, Markdown OKF Studio
SHALL offer palette buttons and slash commands that write alerts, task list boxes, collapsible
sections, footnotes, keyboard keys and choice lists into the block text at the selection, each in
one undoable step, or leave the text unchanged and say why.

### Preserved stakeholder intent

Writers of GitHub-style documents expect to insert a construct from a button without remembering its
syntax.

A writer of GitHub-style documents needs to insert an alert, a task list, a collapsible section or a
footnote from a button without remembering the syntax, so that the insertion can be taken back with
a single undo.

### Rationale and constraints

- These buttons are offered from the GitHub Flavored Markdown mode up: the MyST and Full modes list them too, because the modes add up.
- A construct is written into the text of the block; the preview renders it afterwards.
- An action that cannot apply, such as an alert command inside an alert, produces no edit.
- Each insertion is one undoable edit, saved with the other text of that editor.

### Use case diagram

```mermaid
sequenceDiagram
    actor Writer
    participant Palette as Palette or slash menu
    participant Action as GFM action
    participant Field as Text box
    Writer->>Palette: press Alert or type /alert
    Palette->>Action: run on the touched lines
    alt the caret is outside an alert
        Action->>Field: quote the lines under a note head, one edit
        Palette-->>Writer: list of alert types at the caret
        Writer->>Palette: choose a type
        Palette->>Field: the type word of the head is replaced
    else the caret is already in an alert
        Action-->>Writer: the text is unchanged
    end
```

An alert is one undoable edit followed by a choice of its type.

### Main paths

#### Path S1: Insert an alert

1. The palette is shown above the text box in the GFM mode
   - SwRS-MDOKFSTUDIO-EDIT-093: the writer presses Alert and the touched lines are quoted under a note head, with a list of the five types at the caret
2. An alert is written and its type list is open
   - SwRS-MDOKFSTUDIO-EDIT-080: the writer undoes and the edit is taken back in one step
3. The text is as it was before the button

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-093](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-093.md): The Alert button inserts a GitHub alert and offers its types
  - [SwRS-MDOKFSTUDIO-EDIT-094](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-094.md): The Collapsible button wraps lines in a details element
  - [SwRS-MDOKFSTUDIO-EDIT-095](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-095.md): The Footnote button adds a numbered reference and an empty definition
  - [SwRS-MDOKFSTUDIO-EDIT-124](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-124.md): The type list opens when the caret is on an alert or admonition type
  - [SwRS-MDOKFSTUDIO-EDIT-129](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-129.md): Inline marker buttons toggle their markers around the selection
  - [SwRS-MDOKFSTUDIO-EDIT-130](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-130.md): Line-prefix buttons toggle their prefix on the touched lines
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-080](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-080.md): A palette action edits in one undo step or leaves the text as is
<!-- okf:links:end -->
