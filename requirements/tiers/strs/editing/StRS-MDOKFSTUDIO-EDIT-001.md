---
type: StRS
id: StRS-MDOKFSTUDIO-EDIT-001
uuid: f7c2af3c-c6f3-4fd8-bd4f-f42a097d548d
title: "A writer toggles task checkboxes from the preview"
description: "When a writer clicks a task checkbox in the preview, Markdown OKF Studio
  SHALL change only that character of the source as one undoable step, or refuse with
  a reason and return the box to its previous state."
project: markdown-okf-schema-studio
scope: editing
req_lifecycle: proposed
status: stable
origin: native
tier: StRS
derives_from: []
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-009
- SwRS-MDOKFSTUDIO-EDIT-013
- SwRS-MDOKFSTUDIO-GFM-016
scenarios:
- id: S1
  title: Tick a task
user_need: "A writer or a reviewer needs to tick task checkboxes directly in the preview
  so that the source changes by exactly that character."
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-001
- SwRS-MDOKFSTUDIO-MDEXT-002
- SwRS-MDOKFSTUDIO-MDEXT-003
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/editing.test.ts
accepted_in_files:
- test/integration/checkboxToggle.test.ts
---

## A writer toggles task checkboxes from the preview

### Normative behavior

When a writer clicks a task checkbox in the preview, Markdown OKF Studio SHALL change only that
character of the source as one undoable step, or refuse with a reason and return the box to its
previous state.

### Preserved stakeholder intent

Writers and reviewers expect to tick a task checkbox without opening an editor, and expect the
source to stay otherwise untouched.

A writer or a reviewer needs to tick task checkboxes directly in the preview so that the source
changes by exactly that character.

### Rationale and constraints

- A toggle is refused while an edit is open, when the preview is out of date, and for a file that VS Code holds read-only; the box then returns to its previous state.

### Use case diagram

```mermaid
sequenceDiagram
    actor W as Writer
    participant P as Preview page
    participant H as Extension host
    W->>P: clicks a task checkbox
    P->>H: asks to toggle that checkbox
    alt the preview is current, no edit is open and the file is writable
        H->>H: changes only the character between the brackets, as one undo step
        H-->>P: saved
        P-->>W: the box keeps its new state and the preview refreshes once
    else an edit is open, the preview is stale or the file is read-only
        H-->>P: refused, with its reason
        P-->>W: the box returns to its previous state and the reason shows next to it
    end
```

### Main paths

#### Path S1: Tick a task

1. A task-list item holds [ ]
   - SwRS-MDOKFSTUDIO-GFM-016: the page renders a checkbox in place of the bullet
   - Option SwRS-MDOKFSTUDIO-GFM-016 (refusal): a marker with another meaning stays literal
   - Option SwRS-MDOKFSTUDIO-MDEXT-002 (nominal): a marker in a paragraph, a table cell, a directive body or an admonition title renders a checkbox too
2. The task shows a checkbox
   - SwRS-MDOKFSTUDIO-EDIT-001: a click edits only the character between the brackets
   - Option SwRS-MDOKFSTUDIO-EDIT-001 (refusal): the host refuses the toggle, the checkbox reverts and the reason shows next to it
   - Option SwRS-MDOKFSTUDIO-MDEXT-003 (nominal): a click on a checkbox in a table cell edits the same character
   - Option SwRS-MDOKFSTUDIO-EDIT-009 (nominal): an open block editor makes the toggle refused with its reason
3. The source holds [x] for the task
   - SwRS-MDOKFSTUDIO-EDIT-013: the edit is one undo step and the preview refreshes once
4. The checkbox is shown ticked

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-001](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-001.md): Clicking a checkbox toggles one source character
  - [SwRS-MDOKFSTUDIO-MDEXT-002](../../swrs/markdown-extensions/SwRS-MDOKFSTUDIO-MDEXT-002.md): Task list markers outside list items render as checkboxes
  - [SwRS-MDOKFSTUDIO-MDEXT-003](../../swrs/markdown-extensions/SwRS-MDOKFSTUDIO-MDEXT-003.md): Clicking a checkbox in a table cell toggles one source character
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-009](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-009.md): One edit at a time: an open editor blocks competing actions
  - [SwRS-MDOKFSTUDIO-EDIT-013](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-013.md): A source edit made for the preview is one undo step and renders once
  - [SwRS-MDOKFSTUDIO-GFM-016](../../swrs/gfm/SwRS-MDOKFSTUDIO-GFM-016.md): A task list item renders as a checkbox with its source position
<!-- okf:links:end -->
