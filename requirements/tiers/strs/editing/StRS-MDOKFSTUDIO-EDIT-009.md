---
type: StRS
id: StRS-MDOKFSTUDIO-EDIT-009
uuid: 996e4b9c-9d5e-48eb-9deb-05e7354863f8
title: "A writer's preview edits land exactly or are refused with a reason"
description: "When a writer's edit, move, cut or paste reaches the file, Markdown
  OKF Studio SHALL change exactly the lines the writer meant as one undo step with
  the line endings of the document and of the block kept, or refuse it with a reason
  the writer can read and leave the file and the clipboard as they were."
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
depends_on:
- SwRS-MDOKFSTUDIO-EDIT-009
scenarios:
- id: S1
  title: Edit a block and undo it
- id: S2
  title: Cut blocks and paste them
user_need: "A writer needs every change made from the preview to land on the lines
  meant, revert with one undo and keep the line endings of the document, or to be
  refused with a reason, so that nothing lands on the wrong text, the writer is told
  why an edit, move or paste cannot be done, and the document and the clipboard stay
  untouched."
derived_by:
- SwRS-MDOKFSTUDIO-EDIT-010
- SwRS-MDOKFSTUDIO-EDIT-013
- SwRS-MDOKFSTUDIO-EDIT-018
- SwRS-MDOKFSTUDIO-EDIT-021
- SwRS-MDOKFSTUDIO-EDIT-022
- SwRS-MDOKFSTUDIO-EDIT-023
- SwRS-MDOKFSTUDIO-EDIT-029
- SwRS-MDOKFSTUDIO-EDIT-030
- SwRS-MDOKFSTUDIO-EDIT-034
- SwRS-MDOKFSTUDIO-EDIT-036
- SwRS-MDOKFSTUDIO-EDIT-042
- SwRS-MDOKFSTUDIO-EDIT-047
- SwRS-MDOKFSTUDIO-EDIT-048
- SwRS-MDOKFSTUDIO-EDIT-049
- SwRS-MDOKFSTUDIO-EDIT-050
- SwRS-MDOKFSTUDIO-EDIT-051
- SwRS-MDOKFSTUDIO-EDIT-052
- SwRS-MDOKFSTUDIO-EDIT-071
- SwRS-MDOKFSTUDIO-EDIT-142
- SwRS-MDOKFSTUDIO-EDIT-143
- SwRS-MDOKFSTUDIO-TRUST-003
- SwRS-MDOKFSTUDIO-TRUST-012
- SwRS-MDOKFSTUDIO-TRUST-013
default_owner_email: gaetan@xeberon.net
tested_in_files:
- test/walks/editing.test.ts
accepted_in_files:
- test/integration/realInput/blockKeys.ts
- test/integration/realInput/textEditing.ts
---

## A writer's preview edits land exactly or are refused with a reason

### Normative behavior

When a writer's edit, move, cut or paste reaches the file, Markdown OKF Studio SHALL change exactly
the lines the writer meant as one undo step with the line endings of the document and of the block
kept, or refuse it with a reason the writer can read and leave the file and the clipboard as they
were.

### Preserved stakeholder intent

Writers expect the preview not to corrupt the file when the page and the file disagree.

Writers expect a refusal to be explained and harmless: a stale preview, a file that VS Code holds
read-only, an included block, the frontmatter or another open edit.

Writers expect preview edits to join the undo history of the file in a few clear steps.

Writers expect the preview to leave line endings alone, so version control shows only the lines they
changed.

A writer needs every change made from the preview to land on the lines meant, revert with one undo
and keep the line endings of the document, or to be refused with a reason, so that nothing lands on
the wrong text, the writer is told why an edit, move or paste cannot be done, and the document and
the clipboard stay untouched.

### Rationale and constraints

- A change that no longer fits the current text of the file is refused.
- A change is never half-applied.
- The text a writer typed stays in the editor when a save is refused.
- Autosaves of one session merge into one undo step in a text editor that shows the file; moves, cuts and pastes use explicit undo stops.

### Use case diagram

An edit from the preview reaching the file, or refused with a reason.

```mermaid
sequenceDiagram
    actor Writer
    participant Preview
    participant VSCode as VS Code
    participant File
    Writer->>Preview: saves a block, moves, cuts or pastes blocks
    Preview->>VSCode: change with the shown revision and line ranges
    alt stale revision, ranges off, included block or other edit open
        VSCode-->>Preview: refusal with a reason
        Preview-->>Writer: reason shown, typed text and clipboard kept
    else change fits the current text
        VSCode->>File: one edit, line endings kept, one undo step
        VSCode-->>Preview: one render of the changed file
    else VS Code does not apply the edit
        VSCode-->>Preview: VS Code could not apply, with the reason
        Preview-->>Writer: reason shown, file unchanged
    end
```

### Main paths

#### Path S1: Edit a block and undo it

1. A block editor is open
   - SwRS-MDOKFSTUDIO-EDIT-010: the typed text is autosaved as the smallest single replacement
   - Option SwRS-MDOKFSTUDIO-EDIT-034 (refusal): a refused save keeps the typed text and says why
2. The typed text is in the document
   - SwRS-MDOKFSTUDIO-EDIT-013: the edit is one undo step and the preview renders once
   - Option SwRS-MDOKFSTUDIO-EDIT-013 (refusal): an edit that VS Code does not apply or rejects is answered with a reason
   - Option SwRS-MDOKFSTUDIO-EDIT-036: the line endings of the document are kept
3. The edit is one undo step with the line endings kept

#### Path S2: Cut blocks and paste them

1. A run of blocks is selected
   - SwRS-MDOKFSTUDIO-EDIT-029: a cut puts their Markdown on the clipboard and deletes them with one blank separator
   - Option SwRS-MDOKFSTUDIO-EDIT-022 (refusal): ranges that do not match the document are refused with a reason
   - Option SwRS-MDOKFSTUDIO-EDIT-023 (refusal): copy and cut of an included block are refused
2. The blocks are on the clipboard and gone from the document
   - SwRS-MDOKFSTUDIO-EDIT-030: paste inserts the clipboard text as new blocks after the insert point
   - Option SwRS-MDOKFSTUDIO-EDIT-030 (refusal): the document changed while the clipboard was read
3. The blocks are in their new place

<!-- okf:links:start -->
### Links

<!-- Generated from the frontmatter relations; edit them instead. -->

- Derived by:
  - [SwRS-MDOKFSTUDIO-EDIT-010](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-010.md): Typing is autosaved as the smallest single replacement
  - [SwRS-MDOKFSTUDIO-EDIT-013](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-013.md): A source edit made for the preview is one undo step and renders once
  - [SwRS-MDOKFSTUDIO-EDIT-018](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-018.md): The host inserts a new block with clean blank lines
  - [SwRS-MDOKFSTUDIO-EDIT-021](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-021.md): The host swaps two blocks in one edit and keeps their separators
  - [SwRS-MDOKFSTUDIO-EDIT-022](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-022.md): The host refuses moves and clipboard edits for mismatched ranges
  - [SwRS-MDOKFSTUDIO-EDIT-023](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-023.md): An included block is refused by moves, clipboard edits and selection
  - [SwRS-MDOKFSTUDIO-EDIT-029](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-029.md): Cut removes the selected blocks and leaves one blank separator
  - [SwRS-MDOKFSTUDIO-EDIT-030](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-030.md): Paste inserts clipboard blocks after the selection or insert point
  - [SwRS-MDOKFSTUDIO-EDIT-034](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-034.md): A refused open or save keeps the typed text and says why
  - [SwRS-MDOKFSTUDIO-EDIT-036](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-036.md): Preview edits keep the line endings of the document
  - [SwRS-MDOKFSTUDIO-EDIT-042](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-042.md): The host ignores a malformed block-editing message and changes nothing
  - [SwRS-MDOKFSTUDIO-EDIT-047](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-047.md): An emptied block or list item is deleted with its separator
  - [SwRS-MDOKFSTUDIO-EDIT-048](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-048.md): A block selection is deleted with one separator in one undo step
  - [SwRS-MDOKFSTUDIO-EDIT-049](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-049.md): Edit mode shows each blank line as a blank-line block
  - [SwRS-MDOKFSTUDIO-EDIT-050](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-050.md): A blank-line block takes the arrows, Enter and a click
  - [SwRS-MDOKFSTUDIO-EDIT-051](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-051.md): Typing or pasting in a blank-line block replaces that blank line
  - [SwRS-MDOKFSTUDIO-EDIT-052](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-052.md): Removing a blank-line block removes that one blank line
  - [SwRS-MDOKFSTUDIO-EDIT-071](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-071.md): An edit too big to save from the preview is refused with a message
  - [SwRS-MDOKFSTUDIO-EDIT-142](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-142.md): A double-click edits the text of a Mermaid box or arrow
  - [SwRS-MDOKFSTUDIO-EDIT-143](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-143.md): A double-click edits the text of a diagram kept in a .mmd file
  - [SwRS-MDOKFSTUDIO-TRUST-003](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-003.md): The host handles page messages the same whatever the trust
  - [SwRS-MDOKFSTUDIO-TRUST-012](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-012.md): The page accepts only registered host messages for its render
  - [SwRS-MDOKFSTUDIO-TRUST-013](../../swrs/trust/SwRS-MDOKFSTUDIO-TRUST-013.md): A page message reaches its handler only if the gate of its type passes
- Depends on:
  - [SwRS-MDOKFSTUDIO-EDIT-009](../../swrs/editing/SwRS-MDOKFSTUDIO-EDIT-009.md): One edit at a time: an open editor blocks competing actions
<!-- okf:links:end -->
